import { db, withTransaction } from '../lib/client.js'
import type { TableClient } from '../lib/query.js'
import { isSafeStoragePath } from '../lib/storage.js'
import type { ApiRequest, ApiResponse } from './context.js'
import { generateToken, getExternalIntegrationStatus, setCors } from './helpers.js'
import { isEmail, isText } from './validation.js'

/**
 * Guest checkout.
 *
 *   GET  ?order_ref=...&access_token=...   order status and download links
 *   POST { action: 'validate', items }     re-prices the cart against the catalogue
 *   POST { action: 'create_order', items, customer, payment_method }
 *
 * Prices, availability and licence terms are always read from the catalogue
 * here, never taken from the browser. Creating an order records it as
 * Pending: it becomes Successful, and its download links are created, only
 * when the payment provider's signed webhook says so (see payments-webhook).
 */

const ALLOWED_METHODS = ['MTN Mobile Money', 'Airtel Money', 'Visa', 'Mastercard']

interface DeliveryPath {
  label: string
  bucket: string
  path: string
}

interface ResolvedItem {
  item_type: 'beat' | 'kit'
  product_id: number
  product_title_snapshot: string
  artwork_url_snapshot: string
  license_id: number | null
  license_name_snapshot: string
  license_terms_snapshot: Record<string, unknown>
  is_exclusive_snapshot: boolean
  unit_price_rwf: number
  quantity: number
  line_total_rwf: number
  private_delivery_paths_snapshot: DeliveryPath[]
}

interface PricedCart {
  ok: true
  items: ResolvedItem[]
  subtotal_rwf: number
  fee_rwf: number
  discount_rwf: number
  total_rwf: number
  currency: string
}

type PricingResult = PricedCart | { ok: false; error: string }

function deliveryPath(label: string, path: unknown): DeliveryPath | null {
  return isSafeStoragePath(path) ? { label, bucket: 'asap-private', path } : null
}

/** Re-prices a cart from the catalogue and collects the private files each item delivers. */
async function validateAndPriceCart(cartItems: unknown, client: TableClient): Promise<PricingResult> {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return { ok: false, error: 'Your cart is empty.' }
  }
  if (cartItems.length > 50) {
    return { ok: false, error: 'Your cart has too many items.' }
  }

  const resolvedItems: ResolvedItem[] = []
  const seenKeys = new Set<string>()

  for (const raw of cartItems) {
    const itemType = raw?.item_type
    const productId = Number(raw?.product_id)
    const licenseId = raw?.license_id ? Number(raw.license_id) : null
    const quantity = itemType === 'beat' ? 1 : Math.max(1, Math.min(10, Number(raw?.quantity) || 1))

    const uniqueKey = `${itemType}:${productId}:${licenseId || 'kit'}`
    if (seenKeys.has(uniqueKey)) continue // the same product twice is still one line
    seenKeys.add(uniqueKey)

    if (itemType === 'beat') {
      if (!licenseId) {
        return { ok: false, error: 'Every beat in your cart must have a valid license selected.' }
      }
      if (!Number.isInteger(productId) || productId <= 0) {
        return { ok: false, error: 'Your cart contains an invalid beat.' }
      }

      const { data: beat } = await client
        .from('beats')
        .select('*')
        .eq('id', productId)
        .eq('status', 'published')
        .forUpdate()
        .maybeSingle()

      if (!beat || !beat.is_available || beat.is_exclusive_sold) {
        return { ok: false, error: `Beat "${raw?.title || `#${productId}`}" is no longer available for licensing.` }
      }

      const { data: license } = await client
        .from('beat_licenses')
        .select('*')
        .eq('id', licenseId)
        .eq('beat_id', beat.id)
        .eq('is_enabled', true)
        .forUpdate()
        .maybeSingle()

      if (!license || license.is_sold) {
        return { ok: false, error: `Selected license for "${beat.title}" is no longer available.` }
      }

      const deliveryPaths: DeliveryPath[] = []
      const master = deliveryPath(`${beat.title} — Master (${license.delivery_formats || 'Audio'})`, beat.private_master_path)
      if (master) deliveryPaths.push(master)

      if (Array.isArray(beat.private_additional_files)) {
        for (const extra of beat.private_additional_files) {
          const tiers = Array.isArray(extra?.license_tiers) ? extra.license_tiers : []
          // No tier list means the file is for every licence.
          if (tiers.length === 0 || tiers.includes(license.tier_type) || license.is_exclusive) {
            const additional = deliveryPath(
              `${beat.title} — ${extra?.label || extra?.filename || 'Stem Pack'}`,
              extra?.path,
            )
            if (additional) deliveryPaths.push(additional)
          }
        }
      }

      resolvedItems.push({
        item_type: 'beat',
        product_id: beat.id,
        product_title_snapshot: beat.title,
        artwork_url_snapshot: beat.artwork_url,
        license_id: license.id,
        license_name_snapshot: license.name,
        license_terms_snapshot: {
          tier_type: license.tier_type,
          usage_permissions: license.usage_permissions,
          commercial_permissions: license.commercial_permissions,
          streaming_limit: license.streaming_limit,
          distribution_limit: license.distribution_limit,
          monetization_allowed: license.monetization_allowed,
          credit_requirement: license.credit_requirement,
          is_exclusive: license.is_exclusive,
          delivery_formats: license.delivery_formats,
          full_terms: license.full_terms,
        },
        is_exclusive_snapshot: Boolean(license.is_exclusive),
        unit_price_rwf: Number(license.price_rwf),
        quantity: 1,
        line_total_rwf: Number(license.price_rwf),
        private_delivery_paths_snapshot: deliveryPaths,
      })
    } else if (itemType === 'kit') {
      if (!Number.isInteger(productId) || productId <= 0) {
        return { ok: false, error: 'Your cart contains an invalid sound kit.' }
      }

      // Locked until the order is written, so a concurrent purchase cannot sell
      // the same kit out from under this one.
      const { data: kit } = await client
        .from('sound_kits')
        .select('*')
        .eq('id', productId)
        .eq('status', 'published')
        .forUpdate()
        .maybeSingle()

      if (!kit || !kit.is_available) {
        return { ok: false, error: `Sound kit "${raw?.title || `#${productId}`}" is currently unavailable.` }
      }

      const deliveryPaths = (Array.isArray(kit.private_files) ? kit.private_files : [])
        .map((file: { path?: unknown; group_label?: string; filename?: string }) =>
          deliveryPath(`${kit.title} — ${file?.group_label || file?.filename || 'Digital Archive'}`, file?.path),
        )
        .filter((path): path is DeliveryPath => path !== null)

      const unitPrice = Number(kit.price_rwf)
      resolvedItems.push({
        item_type: 'kit',
        product_id: kit.id,
        product_title_snapshot: kit.title,
        artwork_url_snapshot: kit.artwork_url,
        license_id: null,
        license_name_snapshot: 'Royalty-Free Kit License',
        license_terms_snapshot: {
          tier_type: 'Sound Kit',
          file_formats: kit.file_formats,
          compatibility: kit.compatibility,
          version: kit.version,
        },
        is_exclusive_snapshot: false,
        unit_price_rwf: unitPrice,
        quantity,
        line_total_rwf: unitPrice * quantity,
        private_delivery_paths_snapshot: deliveryPaths,
      })
    } else {
      return { ok: false, error: 'Unsupported cart item type.' }
    }
  }

  const subtotalRwf = resolvedItems.reduce((sum, item) => sum + item.line_total_rwf, 0)
  const feeRwf = 0
  const discountRwf = 0

  return {
    ok: true,
    items: resolvedItems,
    subtotal_rwf: subtotalRwf,
    fee_rwf: feeRwf,
    discount_rwf: discountRwf,
    total_rwf: subtotalRwf + feeRwf - discountRwf,
    currency: 'RWF',
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
    // Order status. The secret access token is the only way in: there are no
    // accounts, and a guessable order number is not enough.
    if (req.method === 'GET') {
      const { order_ref, access_token } = req.query || {}
      if (!order_ref || !access_token) {
        return res.status(400).json({ error: 'Order reference and secure access token are required.' })
      }

      const { data: order, error } = await db
        .from('orders')
        .select('*')
        .eq('order_ref', String(order_ref).trim())
        .eq('access_token', String(access_token).trim())
        .maybeSingle()

      if (error) throw error
      if (!order) {
        return res.status(404).json({ error: 'Order not found or invalid access token.' })
      }

      const { data: orderItems } = await db
        .from('order_items')
        .select(
          'id, item_type, product_id, product_title_snapshot, artwork_url_snapshot, license_name_snapshot, license_terms_snapshot, is_exclusive_snapshot, unit_price_rwf, quantity, line_total_rwf',
        )
        .eq('order_id', order.id)

      // Download links exist only for a verified payment.
      let downloads: unknown[] = []
      if (order.payment_status === 'Successful') {
        const { data: tokens } = await db
          .from('download_tokens')
          .select('id, order_item_id, token, file_label, download_count, max_downloads, expires_at, is_revoked')
          .eq('order_id', order.id)
          .eq('is_revoked', false)
        downloads = tokens || []
      }

      return res.status(200).json({
        order: {
          order_ref: order.order_ref,
          customer_name: order.customer_name,
          customer_email: order.customer_email,
          customer_country: order.customer_country,
          subtotal_rwf: order.subtotal_rwf,
          fee_rwf: order.fee_rwf,
          discount_rwf: order.discount_rwf,
          total_rwf: order.total_rwf,
          currency: order.currency,
          payment_method: order.payment_method,
          payment_status: order.payment_status,
          delivery_status: order.delivery_status,
          created_at: order.created_at,
        },
        items: orderItems || [],
        downloads,
        integrations: getExternalIntegrationStatus(),
      })
    }

    if (req.method === 'POST') {
      const { action = 'create_order', items = [], customer = {}, payment_method } = req.body || {}

      if (action === 'validate') {
        const priced = await validateAndPriceCart(items, db)
        if (!priced.ok) return res.status(400).json({ error: priced.error })

        return res.status(200).json({
          valid: true,
          subtotal_rwf: priced.subtotal_rwf,
          fee_rwf: priced.fee_rwf,
          discount_rwf: priced.discount_rwf,
          total_rwf: priced.total_rwf,
          currency: priced.currency,
          items: priced.items.map((item) => ({
            item_type: item.item_type,
            product_id: item.product_id,
            title: item.product_title_snapshot,
            artwork_url: item.artwork_url_snapshot,
            license_id: item.license_id,
            license_name: item.license_name_snapshot,
            is_exclusive: item.is_exclusive_snapshot,
            unit_price_rwf: item.unit_price_rwf,
            quantity: item.quantity,
            line_total_rwf: item.line_total_rwf,
          })),
          integrations: getExternalIntegrationStatus(),
        })
      }

      if (action !== 'create_order') {
        return res.status(400).json({ error: 'Unsupported checkout action.' })
      }

      const name = isText(customer?.full_name, 120) ? customer.full_name.trim() : ''
      const email = isText(customer?.email, 254) ? customer.email.trim().toLowerCase() : ''
      const country = isText(customer?.country, 80) ? customer.country.trim() : 'Rwanda'
      const phone = isText(customer?.phone, 40) ? customer.phone.trim() : ''

      if (!name || !email || !country) {
        return res.status(400).json({ error: 'Full name, email address, and country are required.' })
      }
      if (!isEmail(email)) {
        return res.status(400).json({ error: 'A valid email address is mandatory for digital delivery.' })
      }
      if (!ALLOWED_METHODS.includes(payment_method)) {
        return res.status(400).json({ error: 'Please select a valid payment method.' })
      }
      if ((payment_method === 'MTN Mobile Money' || payment_method === 'Airtel Money') && !phone) {
        return res.status(400).json({ error: 'A Mobile Money phone number is required for MTN/Airtel payments.' })
      }

      // The order, its lines and its pending payment are written together.
      const created = await withTransaction(async (txDb) => {
        const priced = await validateAndPriceCart(items, txDb)
        if (!priced.ok) return { status: 400, body: { error: priced.error } }

        const orderRef = `SKY-ORD-${Date.now().toString(36).toUpperCase()}-${generateToken(2).toUpperCase()}`
        const accessToken = generateToken(24)
        const txRef = `SKY-TX-${generateToken(6).toUpperCase()}`
        const nowIso = new Date().toISOString()

        const { data: createdOrder, error: orderError } = await txDb
          .from('orders')
          .insert({
            order_ref: orderRef,
            access_token: accessToken,
            customer_name: name,
            customer_email: email,
            customer_country: country,
            customer_phone: phone,
            subtotal_rwf: priced.subtotal_rwf,
            fee_rwf: priced.fee_rwf,
            discount_rwf: priced.discount_rwf,
            total_rwf: priced.total_rwf,
            currency: 'RWF',
            payment_method,
            payment_status: 'Pending',
            delivery_status: 'Awaiting Payment',
            created_at: nowIso,
            updated_at: nowIso,
          })
          .select('*')
          .single()

        if (orderError) throw orderError

        const { error: itemsError } = await txDb.from('order_items').insert(
          priced.items.map((item) => ({
            ...item,
            order_id: createdOrder.id,
            created_at: nowIso,
          })),
        )
        if (itemsError) throw itemsError

        const integration = getExternalIntegrationStatus()

        // A real Pending transaction. Payment is never assumed to have happened.
        const { data: paymentRow, error: paymentError } = await txDb
          .from('payments')
          .insert({
            tx_ref: txRef,
            provider_tx_ref: null,
            order_id: createdOrder.id,
            order_ref: orderRef,
            customer_name: name,
            customer_email: email,
            method: payment_method,
            amount_rwf: priced.total_rwf,
            currency: 'RWF',
            status: 'Pending',
            provider_name: integration.active_payment_provider,
            verification_details: {
              gateway_configured: integration.payment_gateway_configured,
              note: integration.payment_gateway_configured
                ? 'Payment initialized with gateway; awaiting webhook verification.'
                : 'Order and Pending transaction created. External Rwanda payment gateway credentials (Flutterwave / DPO Pay) are not configured in this environment, so live charge redirect and automatic verification are blocked until merchant keys are supplied.',
            },
            created_at: nowIso,
          })
          .select('*')
          .single()

        if (paymentError) throw paymentError

        return {
          status: 201,
          body: {
            order_ref: createdOrder.order_ref,
            access_token: createdOrder.access_token,
            tx_ref: paymentRow.tx_ref,
            total_rwf: createdOrder.total_rwf,
            currency: createdOrder.currency,
            payment_method: createdOrder.payment_method,
            payment_status: createdOrder.payment_status,
            gateway_configured: integration.payment_gateway_configured,
            gateway_notice: integration.payment_gateway_configured
              ? 'Redirecting to payment provider...'
              : 'Your order has been securely recorded with Pending status. Live Visa, Mastercard, MTN Mobile Money, and Airtel Money charges require merchant API credentials (Flutterwave / DPO Pay Rwanda), which are not provisioned in this environment. No simulated payment or unauthorized download has been issued.',
          },
        }
      })

      return res.status(created.status).json(created.body)
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (error) {
    console.error('Checkout API error:', error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Checkout operation failed.' })
  }
}
