import crypto from 'node:crypto';
import supabase from '../../api/db-client.js';

export function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Verif-Hash');
}

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password, expectedHash, salt) {
  const computed = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export function getClientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string') return xf.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

// Ensure initial administrator ('admin' / '@321') exists once without ever overwriting existing password
export async function ensureInitialAdmin() {
  const { data: existing, error } = await supabase
    .from('admin_users')
    .select('id, username')
    .limit(1);

  if (error) throw error;
  if (existing && existing.length > 0) return existing[0];

  const { hash, salt } = hashPassword('@321');
  const { data: created, error: insertErr } = await supabase
    .from('admin_users')
    .insert({
      username: 'admin',
      display_name: 'A$AP Sky Admin',
      password_hash: hash,
      password_salt: salt,
      must_change_password: true,
      created_at: new Date().toISOString(),
    })
    .select('id, username')
    .single();

  if (insertErr) throw insertErr;
  return created;
}

export async function verifyAdminRequest(req, { allowPasswordChangeRequired = false } = {}) {
  const authHeader = req.headers.authorization || '';
  const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!rawToken) {
    return { ok: false, status: 401, error: 'Administrator authentication required.' };
  }

  const tokenHash = sha256Hex(rawToken);
  const { data: session, error: sessErr } = await supabase
    .from('admin_sessions')
    .select('*')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (sessErr || !session) {
    return { ok: false, status: 401, error: 'Invalid or expired administrator session.' };
  }

  if (new Date(session.expires_at).getTime() <= Date.now()) {
    await supabase.from('admin_sessions').delete().eq('id', session.id);
    return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
  }

  const { data: admin, error: adminErr } = await supabase
    .from('admin_users')
    .select('id, username, display_name, must_change_password, last_login_at')
    .eq('id', session.admin_id)
    .maybeSingle();

  if (adminErr || !admin) {
    return { ok: false, status: 401, error: 'Administrator account not found.' };
  }

  if (admin.must_change_password && !allowPasswordChangeRequired) {
    return {
      ok: false,
      status: 403,
      code: 'PASSWORD_CHANGE_REQUIRED',
      error: 'You must update the initial administrator password before performing operations.',
    };
  }

  return { ok: true, admin, session };
}

export async function logAdminActivity({ username, action, entityType = null, entityId = null, details = '', ip = '' }) {
  try {
    await supabase.from('activity_logs').insert({
      admin_username: username || 'admin',
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      details,
      ip_address: ip,
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Activity log error:', err.message);
  }
}

// Strip all private storage paths before sending beat or kit records to public visitors
export function sanitizePublicBeat(beat, licenses = []) {
  if (!beat) return null;
  const activeLicenses = licenses
    .filter((l) => l.beat_id === beat.id && l.is_enabled && (!l.is_sold || l.is_exclusive))
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map((l) => ({
      id: l.id,
      beat_id: l.beat_id,
      name: l.name,
      tier_type: l.tier_type,
      price_rwf: l.price_rwf,
      description: l.description,
      usage_permissions: l.usage_permissions,
      commercial_permissions: l.commercial_permissions,
      streaming_limit: l.streaming_limit,
      distribution_limit: l.distribution_limit,
      monetization_allowed: l.monetization_allowed,
      credit_requirement: l.credit_requirement,
      is_exclusive: l.is_exclusive,
      delivery_formats: l.delivery_formats,
      full_terms: l.full_terms,
      is_sold: Boolean(l.is_sold || beat.is_exclusive_sold),
    }));

  const availablePrices = activeLicenses.filter((l) => !l.is_sold).map((l) => l.price_rwf);
  const computedStarting = availablePrices.length > 0 ? Math.min(...availablePrices) : beat.starting_price_rwf;

  return {
    id: beat.id,
    title: beat.title,
    slug: beat.slug,
    producer_name: beat.producer_name || 'A$AP Sky',
    description: beat.description,
    genre: beat.genre,
    subgenre: beat.subgenre,
    bpm: beat.bpm,
    musical_key: beat.musical_key,
    duration_seconds: beat.duration_seconds,
    duration_label: beat.duration_label,
    mood: beat.mood,
    tags: Array.isArray(beat.tags) ? beat.tags : [],
    artwork_url: beat.artwork_url,
    preview_audio_url: beat.preview_audio_url,
    waveform_peaks: Array.isArray(beat.waveform_peaks) ? beat.waveform_peaks : [],
    audio_source: beat.audio_source || 'native',
    soundcloud_url: beat.soundcloud_url || '',
    soundcloud_embed_enabled: Boolean(beat.soundcloud_embed_enabled),
    soundcloud_display_mode: beat.soundcloud_display_mode || 'visual',
    starting_price_rwf: computedStarting,
    is_featured: Boolean(beat.is_featured),
    featured_order: beat.featured_order || 0,
    is_available: Boolean(beat.is_available) && !beat.is_exclusive_sold,
    is_exclusive_sold: Boolean(beat.is_exclusive_sold),
    play_count: beat.play_count || 0,
    created_at: beat.created_at,
    licenses: activeLicenses,
  };
}

export function sanitizePublicKit(kit) {
  if (!kit) return null;
  return {
    id: kit.id,
    title: kit.title,
    slug: kit.slug,
    creator: kit.creator || 'A$AP Sky',
    category_id: kit.category_id,
    category_name: kit.category_name,
    subcategory: kit.subcategory,
    short_description: kit.short_description,
    description: kit.description,
    price_rwf: kit.price_rwf,
    artwork_url: kit.artwork_url,
    demo_audio_url: kit.demo_audio_url,
    demo_waveform_peaks: Array.isArray(kit.demo_waveform_peaks) ? kit.demo_waveform_peaks : [],
    demo_duration_seconds: kit.demo_duration_seconds || 0,
    contents_list: Array.isArray(kit.contents_list) ? kit.contents_list : [],
    sample_count: kit.sample_count || 0,
    file_formats: kit.file_formats,
    compatibility: kit.compatibility,
    file_size_label: kit.file_size_label,
    version: kit.version || '1.0',
    tags: Array.isArray(kit.tags) ? kit.tags : [],
    is_featured: Boolean(kit.is_featured),
    featured_order: kit.featured_order || 0,
    is_available: Boolean(kit.is_available),
    created_at: kit.created_at,
  };
}

export function getExternalIntegrationStatus() {
  const flutterwaveConfigured = Boolean(process.env.FLUTTERWAVE_SECRET_KEY && process.env.FLUTTERWAVE_PUBLIC_KEY);
  const dpoConfigured = Boolean(process.env.DPO_COMPANY_TOKEN);
  const smtpConfigured = Boolean(process.env.RESEND_API_KEY || process.env.SMTP_HOST);
  return {
    payment_gateway_configured: flutterwaveConfigured || dpoConfigured,
    active_payment_provider: flutterwaveConfigured
      ? 'Flutterwave Rwanda'
      : dpoConfigured
        ? 'DPO Pay Rwanda'
        : 'Not Configured (Awaiting Merchant API Keys)',
    supported_methods: ['MTN Mobile Money', 'Airtel Money', 'Visa', 'Mastercard'],
    email_service_configured: smtpConfigured,
    active_email_provider: process.env.RESEND_API_KEY
      ? 'Resend Transactional'
      : process.env.SMTP_HOST
        ? 'Custom SMTP'
        : 'Not Configured (Awaiting Transactional Email Credentials)',
  };
}

export function buildPurchaseEmailHtml({ order, items, downloadLinks, supportEmail = 'studio@asapsky.rw', baseUrl = '' }) {
  const rowsHtml = items
    .map((item) => {
      const itemLinks = downloadLinks.filter((d) => d.order_item_id === item.id);
      const buttons = itemLinks
        .map(
          (dl) =>
            `<a href="${baseUrl}/api/download?token=${dl.token}" style="display:inline-block;margin-top:8px;margin-right:8px;padding:8px 14px;background:#8B5CF6;color:#FFFFFF;text-decoration:none;border-radius:6px;font-size:12px;font-weight:600;">Download ${dl.file_label}</a>`
        )
        .join('');
      return `
        <tr>
          <td style="padding:14px 0;border-bottom:1px solid #23222E;">
            <div style="font-weight:700;color:#FFFFFF;font-size:15px;">${item.product_title_snapshot}</div>
            <div style="color:#A1A1AA;font-size:12px;margin-top:3px;">${
              item.item_type === 'beat' ? `Beat License: ${item.license_name_snapshot || 'Standard'}` : 'Digital Sound Kit'
            } &times; ${item.quantity}</div>
            ${buttons ? `<div style="margin-top:6px;">${buttons}</div>` : ''}
          </td>
          <td style="padding:14px 0;border-bottom:1px solid #23222E;text-align:right;color:#FFFFFF;font-family:monospace;font-size:14px;vertical-align:top;">
            ${Number(item.line_total_rwf).toLocaleString()} RWF
          </td>
        </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>A$AP Sky Order ${order.order_ref}</title></head>
<body style="margin:0;padding:24px;background:#070708;color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#14141A;border:1px solid #272732;border-radius:16px;padding:32px;">
    <div style="letter-spacing:0.22em;font-size:12px;color:#A78BFA;font-weight:700;text-transform:uppercase;">A$AP SKY // DIGITAL DELIVERY</div>
    <h1 style="margin:10px 0 6px;font-size:26px;color:#FFFFFF;">Thank you, ${order.customer_name}.</h1>
    <p style="margin:0 0 24px;color:#A1A1AA;font-size:14px;">Your verified order <strong style="color:#FFFFFF;">${order.order_ref}</strong> is ready for secure download.</p>
    <div style="background:#0C0C10;border:1px solid #23222E;border-radius:10px;padding:16px;margin-bottom:24px;font-size:13px;color:#A1A1AA;">
      <div><strong style="color:#FFFFFF;">Order Reference:</strong> ${order.order_ref}</div>
      <div style="margin-top:4px;"><strong style="color:#FFFFFF;">Date:</strong> ${new Date(order.created_at).toUTCString()}</div>
      <div style="margin-top:4px;"><strong style="color:#FFFFFF;">Payment Method:</strong> ${order.payment_method} (${order.payment_status})</div>
    </div>
    <table style="width:100%;border-collapse:collapse;">${rowsHtml}</table>
    <div style="margin-top:20px;text-align:right;font-size:18px;font-weight:700;color:#FFFFFF;">
      Total Paid: <span style="color:#A78BFA;font-family:monospace;">${Number(order.total_rwf).toLocaleString()} ${order.currency}</span>
    </div>
    <p style="margin-top:28px;padding-top:18px;border-top:1px solid #23222E;color:#71717A;font-size:12px;line-height:1.6;">
      Download links are time-limited and subject to configured download count limits for security. Keep a copy of your license terms for your records. Need assistance? Contact <a href="mailto:${supportEmail}" style="color:#A78BFA;">${supportEmail}</a>.
    </p>
  </div>
</body>
</html>`;
}
