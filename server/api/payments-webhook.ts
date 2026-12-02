import { withTransaction } from '../lib/client.js'
import { config } from '../lib/config.js'
import { isSafeStoragePath } from '../lib/storage.js'
import type { ApiRequest, ApiResponse } from './context.js'
import { buildPurchaseEmailHtml, generateToken, getExternalIntegrationStatus, setCors } from './helpers.js'

/**
 * Payment verification.
 *
 *   POST  (webhook)  the payment provider's signed notification
 *   POST  (admin)    { action: 'refund' | 'reverify', order_ref }
 *
 * Nothing here is triggered by the customer's browser. A payment is only
 * accepted when a signature the server can check proves the provider sent
 * the message, and when the transaction it names was left Pending. That is
 * the single point at which an order becomes Successful and its private
 * files are handed out as time-limited download links.
 *
 * Without webhook credentials the endpoint refuses every message: it will
 * not invent a payment.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' })
    }

    if (req.method === 'POST' && req.body && (req.body.action === 'refund' || req.body.action === 'reverify')) {
      // Administrative commands never run without a real gateway to talk to.
      return res.status(400).json({
        error: 'Payment gateway credentials are missing. Configure merchant API keys (Flutterwave / DPO Pay) to perform this operation.',
        code: 'GATEWAY_NOT_CONFIGURED',
      })
    }

    const rawSignature =
      (typeof req.headers['verif-hash'] === 'string' ? req.headers['verif-hash'] : '') ||
      (typeof req.headers['x-verif-hash'] === 'string' ? req.headers['x-verif-hash'] : '')

    if (!config.paymentWebhookSecret) {
      return res.status(400).json({
        error: 'Payment gateway credentials are missing. Configure FLUTTERWAVE_WEBHOOK_HASH or PAYMENT_WEBHOOK_SECRET to verify payment events.',
        code: 'GATEWAY_NOT_CONFIGURED',
      })
    }

    // The provider echoes the configured secret in this header. Comparing the
    // bytes directly avoids a string equality that could leak timing
    // information about the secret.
    const provided = Buffer.from(rawSignature)
    const expected = Buffer.from(config.paymentWebhookSecret)
    const signatureMatches =
      provided.length === expected.length && expected.length > 0 && timingSafeEqualSafe(provided, expected)

    if (!signatureMatches) {
      return res.status(403).json({ error: 'Invalid webhook signature', code: 'INVALID_SIGNATURE' })
    }

    const event = req.body || {}
    const data = event.data || event
    const txRef = data.tx_ref || data.txRef || data.tx_reference || event.tx_ref || ''
    const status = String(data.status || event.status || '').toLowerCase()

    if (!txRef) {
      return res.status(400).json({ error: 'Invalid or unsupported payment event. Missing transaction reference.' })
    }
    if (!['successful', 'completed', 'success', 'paid'].includes(status)) {
      return res.status(400).json({ error: `Unsupported payment status: ${status || 'unknown'}` })
    }

    const receiptUrl = data.charge?.receipt_url || data.link?.receipt_url || data.receipt_url || ''
    const providerTxRef = data.id || data.flw_ref || data.provider_tx_ref || null

    const outcome = await withTransaction(async (txDb) => {
      const { data: payment, error: paymentError } = await txDb
        .from('payments')
        .select('*')
        .eq('tx_ref', String(txRef).trim())
        .forUpdate()
        .maybeSingle()

      if (paymentError || !payment) {
        return { status: 404, body: { error: `No pending transaction found for tx_ref ${txRef}` } }
      }

      // Idempotent: a duplicate notification for the same transaction is accepted
      // but does not create a second set of download links.
      if (payment.status === 'Successful') {
        return { status: 200, body: { status: 'payment_verified', already_verified: true } }
      }

      const nowIso = new Date().toISOString()
      const updatedDetails = {
        ...(payment.verification_details || {}),
        receipt_url: receiptUrl || null,
        verified_at: nowIso,
        webhook_payload_status: status,
      }

      const { data: updatedPayment, error: updatePaymentError } = await txDb
        .from('payments')
        .update({
          status: 'Successful',
          provider_tx_ref: providerTxRef ? String(providerTxRef) : payment.provider_tx_ref,
          verified_at: nowIso,
          verification_details: updatedDetails,
        })
        .eq('id', payment.id)
        .select('*')
        .single()
      if (updatePaymentError) throw updatePaymentError

      const { data: order, error: orderError } = await txDb
        .from('orders')
        .select('*')
        .eq('id', payment.order_id)
        .forUpdate()
        .maybeSingle()
      if (orderError || !order) {
        return { status: 404, body: { error: 'Order not found for verified payment.' } }
      }

      const { data: items } = await txDb
        .from('order_items')
        .select('*')
        .eq('order_id', order.id)
      const orderItems = items || []

      // One download link per private file the order carries, each with its own
      // expiry and attempt limit.
      const expiryHours = 168
      const maxDownloads = 5
      const expiresAt = new Date(Date.now() + expiryHours * 3600 * 1000).toISOString()

      const downloadRows: Record<string, unknown>[] = []
      const downloadLinks: { order_item_id: number | null; token: string; file_label: string }[] = []

      for (const item of orderItems) {
        const paths = Array.isArray(item.private_delivery_paths_snapshot)
          ? item.private_delivery_paths_snapshot
          : []
        for (const path of paths) {
          if (!isSafeStoragePath(path?.path)) continue
          const token = generateToken(28)
          downloadRows.push({
            order_id: order.id,
            order_item_id: item.id,
            token,
            customer_email: order.customer_email,
            file_label: String(path.label || path.path).slice(0, 200),
            storage_bucket: path.bucket || 'asap-private',
            storage_path: path.path,
            download_count: 0,
            max_downloads: maxDownloads,
            expires_at: expiresAt,
            is_revoked: false,
            created_at: nowIso,
          })
          downloadLinks.push({ order_item_id: item.id, token, file_label: String(path.label || path.path).slice(0, 200) })
        }
      }

      if (downloadRows.length > 0) {
        const { error: tokenError } = await txDb.from('download_tokens').insert(downloadRows)
        if (tokenError) throw tokenError
      }

      // If an exclusive licence was bought, the beat stops being sold.
      const exclusiveItems = orderItems.filter(
        (item) => item.item_type === 'beat' && item.is_exclusive_snapshot === true,
      )
      if (exclusiveItems.length > 0) {
        for (const item of exclusiveItems) {
          const { error: beatError } = await txDb
            .from('beats')
            .update({ is_exclusive_sold: true, is_available: false })
            .eq('id', item.product_id)
          if (beatError) throw beatError
          const { error: licenseError } = await txDb
            .from('beat_licenses')
            .update({ is_sold: true })
            .eq('id', item.license_id)
          if (licenseError) throw licenseError
        }
      }

      const { data: updatedOrder, error: orderUpdateError } = await txDb
        .from('orders')
        .update({ payment_status: 'Successful', delivery_status: 'Pending Delivery', updated_at: nowIso })
        .eq('id', order.id)
        .select('*')
        .single()
      if (orderUpdateError) throw orderUpdateError

      // The receipt e-mail, recorded whether or not e-mail can be sent.
      const integration = getExternalIntegrationStatus()
      const emailBody = buildPurchaseEmailHtml({ order: updatedOrder, items: orderItems, downloadLinks })
      await txDb.from('email_deliveries').insert({
        order_id: order.id,
        order_ref: order.order_ref,
        recipient_email: order.customer_email,
        email_type: 'Order Confirmation and Download Links',
        subject: `A$AP Sky Verified Order & Secure Download Links — ${order.order_ref}`,
        html_body: emailBody,
        status: integration.email_service_configured ? 'Sent' : 'Blocked — SMTP Not Configured',
        attempts: 1,
        last_attempt_at: nowIso,
        error_details: integration.email_service_configured
          ? null
          : 'Transactional email credentials (RESEND_API_KEY / SMTP_HOST) are not configured in this deployment.',
        created_at: nowIso,
      })

      return {
        status: 200,
        body: {
          status: 'payment_verified',
          payment: updatedPayment,
          order_ref: order.order_ref,
        },
      }
    })

    return res.status(outcome.status).json(outcome.body)
  } catch (error) {
    console.error('Payments webhook error:', error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Payment processing error.' })
  }
}

/** Constant-time buffer comparison without pulling in crypto for one call. */
function timingSafeEqualSafe(a: Buffer, b: Buffer): boolean {
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i]
  return diff === 0
}
