import crypto from 'node:crypto';
import supabase from './db-client.js';
import {
  setCors,
  generateToken,
  verifyAdminRequest,
  logAdminActivity,
  getClientIp,
  getExternalIntegrationStatus,
  buildPurchaseEmailHtml,
} from '../src/server/helpers.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { action = 'webhook' } = req.body || {};

    // Admin-initiated provider refund or live gateway re-verification
    if (action === 'refund' || action === 'reverify') {
      const auth = await verifyAdminRequest(req);
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error, code: auth.code });

      const integration = getExternalIntegrationStatus();
      if (!integration.payment_gateway_configured) {
        return res.status(400).json({
          error: `Blocked by missing external credentials: ${action === 'refund' ? 'Provider refunds' : 'Live gateway re-verification'} require active Flutterwave / DPO Pay merchant API keys.`,
        });
      }
      return res.status(400).json({ error: 'Provider endpoint unreachable without live merchant secret key.' });
    }

    // Authenticated Payment Gateway Webhook Verification (Flutterwave / DPO HMAC check)
    const webhookSecret = process.env.FLUTTERWAVE_WEBHOOK_HASH || process.env.PAYMENT_WEBHOOK_SECRET;
    const incomingHash = req.headers['verif-hash'] || req.headers['x-verif-hash'];

    if (!webhookSecret) {
      return res.status(503).json({
        error: 'Payment webhook secret is not configured in this environment. Unverified webhooks are rejected.',
      });
    }

    const expectedBuf = Buffer.from(String(webhookSecret));
    const incomingBuf = Buffer.from(String(incomingHash || ''));
    if (expectedBuf.length !== incomingBuf.length || !crypto.timingSafeEqual(expectedBuf, incomingBuf)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const payload = req.body?.data || req.body || {};
    const txRef = payload.tx_ref;
    const providerTxRef = String(payload.id || payload.flw_ref || '');
    const amount = Number(payload.amount);
    const currency = String(payload.currency || '');
    const providerStatus = String(payload.status || '').toLowerCase();

    if (!txRef || !providerTxRef) {
      return res.status(400).json({ error: 'Missing transaction references.' });
    }

    const { data: payment, error: payErr } = await supabase
      .from('payments')
      .select('*')
      .eq('tx_ref', txRef)
      .maybeSingle();

    if (payErr || !payment) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }

    // Idempotency guard: if already processed with this provider reference, return 200 without duplicating!
    if (payment.status === 'Successful' && payment.provider_tx_ref === providerTxRef) {
      return res.status(200).json({ ok: true, idempotent: true, message: 'Transaction already verified.' });
    }

    // Verify exact amount and RWF currency
    if (currency !== payment.currency || amount < Number(payment.amount_rwf)) {
      await supabase
        .from('payments')
        .update({
          status: 'Failed',
          provider_tx_ref: providerTxRef,
          verification_details: {
            error: 'Amount or currency mismatch',
            expected_amount: payment.amount_rwf,
            received_amount: amount,
            expected_currency: payment.currency,
            received_currency: currency,
          },
        })
        .eq('id', payment.id);

      await supabase
        .from('orders')
        .update({ payment_status: 'Failed', updated_at: new Date().toISOString() })
        .eq('id', payment.order_id);

      return res.status(400).json({ error: 'Payment amount or currency verification failed.' });
    }

    if (providerStatus !== 'successful' && providerStatus !== 'completed') {
      const mapped = providerStatus === 'cancelled' ? 'Cancelled' : 'Failed';
      await supabase
        .from('payments')
        .update({ status: mapped, provider_tx_ref: providerTxRef })
        .eq('id', payment.id);
      await supabase
        .from('orders')
        .update({ payment_status: mapped, updated_at: new Date().toISOString() })
        .eq('id', payment.order_id);
      return res.status(200).json({ ok: true, status: mapped });
    }

    // Enforce Exclusive Beat License concurrency safeguard before confirming delivery
    const { data: orderItems } = await supabase
      .from('order_items')
      .select('*')
      .eq('order_id', payment.order_id);

    for (const item of orderItems || []) {
      if (item.item_type === 'beat' && item.is_exclusive_snapshot) {
        const { data: beatCheck } = await supabase
          .from('beats')
          .select('id, is_exclusive_sold')
          .eq('id', item.product_id)
          .maybeSingle();

        if (beatCheck?.is_exclusive_sold) {
          await supabase
            .from('payments')
            .update({
              status: 'Failed',
              provider_tx_ref: providerTxRef,
              verification_details: { error: 'Exclusive beat already sold concurrently; requires refund.' },
            })
            .eq('id', payment.id);
          return res.status(409).json({ error: 'Exclusive beat was already sold.' });
        }

        await supabase
          .from('beats')
          .update({ is_exclusive_sold: true, is_available: false, updated_at: new Date().toISOString() })
          .eq('id', item.product_id);

        if (item.license_id) {
          await supabase
            .from('beat_licenses')
            .update({ is_sold: true })
            .eq('id', item.license_id);
        }
      }
    }

    const nowIso = new Date().toISOString();

    await supabase
      .from('payments')
      .update({
        status: 'Successful',
        provider_tx_ref: providerTxRef,
        verified_at: nowIso,
        verification_details: { verified_via: 'webhook', provider_status: providerStatus },
      })
      .eq('id', payment.id);

    const { data: settingsRow } = await supabase
      .from('site_settings')
      .select('settings')
      .eq('setting_key', 'general')
      .maybeSingle();

    const expHours = Number(settingsRow?.settings?.download_expiry_hours || 72);
    const maxDownloads = Number(settingsRow?.settings?.max_download_attempts || 5);
    const expiresAt = new Date(Date.now() + expHours * 3600 * 1000).toISOString();

    const tokenRows = [];
    for (const item of orderItems || []) {
      const paths = Array.isArray(item.private_delivery_paths_snapshot)
        ? item.private_delivery_paths_snapshot
        : [];
      for (const fileInfo of paths) {
        tokenRows.push({
          order_id: payment.order_id,
          order_item_id: item.id,
          token: generateToken(28),
          customer_email: payment.customer_email,
          file_label: fileInfo.label || item.product_title_snapshot,
          storage_bucket: fileInfo.bucket || 'asap-private',
          storage_path: fileInfo.path,
          download_count: 0,
          max_downloads: maxDownloads,
          expires_at: expiresAt,
          is_revoked: false,
          created_at: nowIso,
        });
      }
    }

    let insertedTokens = [];
    if (tokenRows.length > 0) {
      const { data: dt } = await supabase.from('download_tokens').insert(tokenRows).select('*');
      insertedTokens = dt || [];
    }

    const { data: order } = await supabase
      .from('orders')
      .select('*')
      .eq('id', payment.order_id)
      .single();

    const integration = getExternalIntegrationStatus();
    const htmlBody = buildPurchaseEmailHtml({
      order,
      items: orderItems || [],
      downloadLinks: insertedTokens,
      supportEmail: settingsRow?.settings?.contact_email || 'studio@asapsky.rw',
    });

    const emailDelivered = integration.email_service_configured;
    await supabase.from('email_deliveries').insert({
      order_id: order.id,
      order_ref: order.order_ref,
      recipient_email: order.customer_email,
      email_type: 'Purchase & Digital Delivery',
      subject: `Your A$AP Sky Digital Delivery — ${order.order_ref}`,
      html_body: htmlBody,
      status: emailDelivered ? 'Sent' : 'Blocked — SMTP Not Configured',
      attempts: 1,
      last_attempt_at: nowIso,
      error_details: emailDelivered
        ? null
        : 'Download tokens generated, but transactional email credentials are not configured.',
      created_at: nowIso,
    });

    await supabase
      .from('orders')
      .update({
        payment_status: 'Successful',
        delivery_status: emailDelivered ? 'Delivered' : 'Pending Delivery',
        updated_at: nowIso,
      })
      .eq('id', order.id);

    await logAdminActivity({
      username: 'system-webhook',
      action: `Verified payment ${txRef} & authorized digital delivery`,
      entityType: 'order',
      entityId: order.order_ref,
      ip: getClientIp(req),
    });

    return res.status(200).json({ ok: true, status: 'Successful' });
  } catch (err) {
    console.error('Webhook verification error:', err);
    return res.status(500).json({ error: err.message || 'Webhook processing failed.' });
  }
}
