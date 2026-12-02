import supabase from './db-client.js';
import {
  setCors,
  verifyAdminRequest,
  logAdminActivity,
  getClientIp,
  slugify,
} from '../src/server/helpers.js';

const CATEGORY_RULES = {
  artwork: {
    bucket: 'asap-public',
    isPrivate: false,
    maxBytes: 15 * 1024 * 1024,
    allowedExt: ['jpg', 'jpeg', 'png', 'webp'],
  },
  studio_photo: {
    bucket: 'asap-public',
    isPrivate: false,
    maxBytes: 20 * 1024 * 1024,
    allowedExt: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm'],
  },
  site_image: {
    bucket: 'asap-public',
    isPrivate: false,
    maxBytes: 15 * 1024 * 1024,
    allowedExt: ['jpg', 'jpeg', 'png', 'webp'],
  },
  beat_preview: {
    bucket: 'asap-public',
    isPrivate: false,
    maxBytes: 40 * 1024 * 1024,
    allowedExt: ['mp3', 'wav', 'ogg', 'm4a'],
  },
  kit_demo: {
    bucket: 'asap-public',
    isPrivate: false,
    maxBytes: 40 * 1024 * 1024,
    allowedExt: ['mp3', 'wav', 'ogg', 'm4a'],
  },
  beat_master: {
    bucket: 'asap-private',
    isPrivate: true,
    maxBytes: 250 * 1024 * 1024,
    allowedExt: ['wav', 'mp3', 'zip', 'flac', 'aiff'],
  },
  kit_archive: {
    bucket: 'asap-private',
    isPrivate: true,
    maxBytes: 500 * 1024 * 1024,
    allowedExt: ['zip', 'wav', 'mp3', 'mid', 'midi', 'fxp', 'fst'],
  },
};

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  try {
    if (req.method === 'GET') {
      const { category, visibility } = req.query || {};
      let query = supabase.from('media_files').select('*').order('created_at', { ascending: false });
      if (category && category !== 'all') query = query.eq('media_category', category);
      if (visibility === 'private') query = query.eq('is_private', true);
      if (visibility === 'public') query = query.eq('is_private', false);

      const { data, error } = await query;
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    if (req.method === 'POST') {
      const {
        action = 'create_upload_url',
        filename,
        mime_type = 'application/octet-stream',
        size_bytes = 0,
        media_category = 'artwork',
        associated_type = null,
        associated_id = null,
        associated_title = null,
        file_base64 = null,
      } = req.body || {};

      const rule = CATEGORY_RULES[media_category];
      if (!rule) {
        return res.status(400).json({ error: `Unsupported media category: ${media_category}` });
      }

      if (!filename) {
        return res.status(400).json({ error: 'Filename is required.' });
      }

      const parts = String(filename).split('.');
      const ext = parts.length > 1 ? parts.pop().toLowerCase() : '';
      if (!rule.allowedExt.includes(ext)) {
        return res.status(400).json({
          error: `Unsupported file format (.${ext}). Allowed formats: ${rule.allowedExt.join(', ').toUpperCase()}`,
        });
      }

      if (Number(size_bytes) > rule.maxBytes) {
        return res.status(400).json({
          error: `File exceeds maximum allowed size (${Math.round(rule.maxBytes / (1024 * 1024))} MB).`,
        });
      }

      const baseSlug = slugify(parts.join('.'));
      const storagePath = `${media_category}/${Date.now()}-${baseSlug}.${ext}`;

      // Step 1: Signed direct-to-Storage upload URL (supports real XHR upload progress for large WAV/ZIP/MP3 files)
      if (action === 'create_upload_url') {
        const { data: signed, error: signErr } = await supabase.storage
          .from(rule.bucket)
          .createSignedUploadUrl(storagePath);

        if (signErr) throw signErr;

        let publicUrl = null;
        if (!rule.isPrivate) {
          const { data: pub } = supabase.storage.from(rule.bucket).getPublicUrl(storagePath);
          publicUrl = pub?.publicUrl || null;
        }

        return res.status(200).json({
          signed_url: signed.signedUrl,
          token: signed.token,
          storage_bucket: rule.bucket,
          storage_path: storagePath,
          is_private: rule.isPrivate,
          public_url: publicUrl,
        });
      }

      // Step 2: Confirm completed storage upload and register in media_files
      if (action === 'confirm_upload') {
        const confirmedPath = req.body.storage_path;
        if (!confirmedPath) return res.status(400).json({ error: 'Missing storage_path to confirm.' });

        let publicUrl = null;
        if (!rule.isPrivate) {
          const { data: pub } = supabase.storage.from(rule.bucket).getPublicUrl(confirmedPath);
          publicUrl = pub?.publicUrl || null;
        }

        const { data: mediaRow, error: insErr } = await supabase
          .from('media_files')
          .insert({
            filename,
            storage_bucket: rule.bucket,
            storage_path: confirmedPath,
            public_url: publicUrl,
            media_category,
            mime_type,
            size_bytes: Number(size_bytes) || 0,
            is_private: rule.isPrivate,
            associated_type,
            associated_id: associated_id ? Number(associated_id) : null,
            associated_title,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();

        if (insErr) throw insErr;

        await logAdminActivity({
          username: auth.admin.username,
          action: `Uploaded ${rule.isPrivate ? 'private' : 'public'} file: ${filename}`,
          entityType: 'media',
          entityId: mediaRow.id,
          details: `${media_category} (${Math.round((Number(size_bytes) || 0) / 1024)} KB)`,
          ip: getClientIp(req),
        });

        return res.status(201).json(mediaRow);
      }

      // Direct base64 fallback for small files
      if (action === 'direct_base64' && file_base64) {
        const buffer = Buffer.from(file_base64, 'base64');
        const { error: upErr } = await supabase.storage
          .from(rule.bucket)
          .upload(storagePath, buffer, { contentType: mime_type, upsert: true });
        if (upErr) throw upErr;

        let publicUrl = null;
        if (!rule.isPrivate) {
          const { data: pub } = supabase.storage.from(rule.bucket).getPublicUrl(storagePath);
          publicUrl = pub?.publicUrl || null;
        }

        const { data: mediaRow, error: insErr } = await supabase
          .from('media_files')
          .insert({
            filename,
            storage_bucket: rule.bucket,
            storage_path: storagePath,
            public_url: publicUrl,
            media_category,
            mime_type,
            size_bytes: buffer.length,
            is_private: rule.isPrivate,
            associated_type,
            associated_id: associated_id ? Number(associated_id) : null,
            associated_title,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (insErr) throw insErr;

        return res.status(201).json(mediaRow);
      }

      return res.status(400).json({ error: 'Invalid upload action.' });
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Media ID is required.' });

      const { data: media } = await supabase
        .from('media_files')
        .select('*')
        .eq('id', Number(id))
        .maybeSingle();

      if (!media) return res.status(404).json({ error: 'Media record not found.' });

      // Prevent unsafe deletion if file is linked to active products or historical download tokens
      if (media.associated_id) {
        return res.status(409).json({
          error: `Unsafe deletion blocked: "${media.filename}" is associated with ${media.associated_type || 'product'} "${media.associated_title || `#${media.associated_id}`}". Detach it from the product first.`,
        });
      }

      const { data: activeTokens } = await supabase
        .from('download_tokens')
        .select('id')
        .eq('storage_path', media.storage_path)
        .limit(1);

      if (activeTokens && activeTokens.length > 0) {
        return res.status(409).json({
          error: 'Unsafe deletion blocked: This private file is referenced by historical customer orders.',
        });
      }

      await supabase.storage.from(media.storage_bucket).remove([media.storage_path]);
      await supabase.from('media_files').delete().eq('id', media.id);

      await logAdminActivity({
        username: auth.admin.username,
        action: `Deleted media file ${media.filename}`,
        entityType: 'media',
        entityId: media.id,
        ip: getClientIp(req),
      });

      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Admin upload API error:', err);
    return res.status(500).json({ error: err.message || 'Upload operation failed.' });
  }
}
