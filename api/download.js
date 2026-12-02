import supabase from './db-client.js';
import { setCors, verifyAdminRequest } from '../src/server/helpers.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { token, admin_media_id } = req.query || {};

    // Admin direct verification preview of private vault files
    if (admin_media_id) {
      const auth = await verifyAdminRequest(req);
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

      const { data: media } = await supabase
        .from('media_files')
        .select('*')
        .eq('id', Number(admin_media_id))
        .maybeSingle();

      if (!media) return res.status(404).json({ error: 'Media file not found.' });

      const { data: signed, error: signErr } = await supabase.storage
        .from(media.storage_bucket)
        .createSignedUrl(media.storage_path, 60, { download: media.filename || true });

      if (signErr || !signed?.signedUrl) {
        return res.status(500).json({ error: signErr?.message || 'Unable to generate private download link.' });
      }

      return res.status(200).json({ url: signed.signedUrl, filename: media.filename });
    }

    if (!token) {
      return res.status(400).json({ error: 'Missing secure download authorization token.' });
    }

    const { data: dl, error } = await supabase
      .from('download_tokens')
      .select('*')
      .eq('token', String(token).trim())
      .maybeSingle();

    if (error || !dl) {
      return res.status(403).json({ error: 'Invalid or unauthorized download link.' });
    }

    if (dl.is_revoked) {
      return res.status(403).json({ error: 'This download authorization has been revoked by the administrator.' });
    }

    if (new Date(dl.expires_at).getTime() <= Date.now()) {
      return res.status(410).json({ error: 'This time-limited download link has expired. Contact support to reissue access.' });
    }

    if (dl.download_count >= dl.max_downloads) {
      return res.status(429).json({ error: `Download limit reached (${dl.max_downloads}/${dl.max_downloads}).` });
    }

    // Verify order ownership & verified payment status
    const { data: order } = await supabase
      .from('orders')
      .select('id, order_ref, payment_status, customer_email')
      .eq('id', dl.order_id)
      .maybeSingle();

    if (!order || order.payment_status !== 'Successful') {
      return res.status(403).json({ error: 'Downloads are strictly restricted to verified paid orders.' });
    }

    // Generate short-lived 60-second signed download URL from private bucket (never exposing raw bucket publicly)
    const { data: signed, error: signErr } = await supabase.storage
      .from(dl.storage_bucket)
      .createSignedUrl(dl.storage_path, 60, { download: true });

    if (signErr || !signed?.signedUrl) {
      return res.status(500).json({ error: 'Protected asset could not be retrieved from private storage.' });
    }

    await supabase
      .from('download_tokens')
      .update({ download_count: dl.download_count + 1 })
      .eq('id', dl.id);

    return res.redirect(302, signed.signedUrl);
  } catch (err) {
    console.error('Secure download error:', err);
    return res.status(500).json({ error: 'Secure download verification failed.' });
  }
}
