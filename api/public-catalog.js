import supabase from './db-client.js';
import {
  setCors,
  sanitizePublicBeat,
  sanitizePublicKit,
  getExternalIntegrationStatus,
} from '../src/server/helpers.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'POST') {
      // Increment public play counter safely without exposing private fields
      const { action, beat_id } = req.body || {};
      if (action === 'record_play' && beat_id) {
        const { data: existing } = await supabase
          .from('beats')
          .select('id, play_count')
          .eq('id', Number(beat_id))
          .eq('status', 'published')
          .maybeSingle();
        if (existing) {
          await supabase
            .from('beats')
            .update({ play_count: (existing.play_count || 0) + 1 })
            .eq('id', existing.id);
        }
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'Invalid public action.' });
    }

    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { type = 'init', slug } = req.query || {};

    if (type === 'beat' && slug) {
      const { data: beat, error } = await supabase
        .from('beats')
        .select('*')
        .eq('slug', String(slug))
        .eq('status', 'published')
        .maybeSingle();
      if (error) throw error;
      if (!beat) return res.status(404).json({ error: 'Beat not found.' });

      const { data: licenses } = await supabase
        .from('beat_licenses')
        .select('*')
        .eq('beat_id', beat.id)
        .order('sort_order', { ascending: true });

      const { data: relatedRaw } = await supabase
        .from('beats')
        .select('*')
        .eq('status', 'published')
        .neq('id', beat.id)
        .limit(4);

      const relIds = (relatedRaw || []).map((b) => b.id);
      let relLicenses = [];
      if (relIds.length > 0) {
        const { data: rl } = await supabase.from('beat_licenses').select('*').in('beat_id', relIds);
        relLicenses = rl || [];
      }

      return res.status(200).json({
        beat: sanitizePublicBeat(beat, licenses || []),
        related: (relatedRaw || []).map((b) => sanitizePublicBeat(b, relLicenses)),
      });
    }

    if (type === 'kit' && slug) {
      const { data: kit, error } = await supabase
        .from('sound_kits')
        .select('*')
        .eq('slug', String(slug))
        .eq('status', 'published')
        .maybeSingle();
      if (error) throw error;
      if (!kit) return res.status(404).json({ error: 'Sound kit not found.' });

      const { data: relatedRaw } = await supabase
        .from('sound_kits')
        .select('*')
        .eq('status', 'published')
        .neq('id', kit.id)
        .limit(4);

      return res.status(200).json({
        kit: sanitizePublicKit(kit),
        related: (relatedRaw || []).map((k) => sanitizePublicKit(k)),
      });
    }

    // Full storefront initialization payload
    const [
      beatsRes,
      licensesRes,
      kitsRes,
      categoriesRes,
      servicesRes,
      contentRes,
      settingsRes,
    ] = await Promise.all([
      supabase.from('beats').select('*').eq('status', 'published').order('created_at', { ascending: false }),
      supabase.from('beat_licenses').select('*').order('sort_order', { ascending: true }),
      supabase.from('sound_kits').select('*').eq('status', 'published').order('created_at', { ascending: false }),
      supabase.from('categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      supabase.from('services').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      supabase.from('site_content').select('*'),
      supabase.from('site_settings').select('*').eq('setting_key', 'general').maybeSingle(),
    ]);

    if (beatsRes.error) throw beatsRes.error;
    if (kitsRes.error) throw kitsRes.error;

    const allLicenses = licensesRes.data || [];
    const beats = (beatsRes.data || []).map((b) => sanitizePublicBeat(b, allLicenses));
    const kits = (kitsRes.data || []).map((k) => sanitizePublicKit(k));

    const contentMap = {};
    for (const row of contentRes.data || []) {
      contentMap[row.section_key] = row.content;
    }

    const rawSettings = settingsRes.data?.settings || {};
    const publicSettings = {
      brand_name: rawSettings.brand_name || 'A$AP Sky',
      tagline: rawSettings.tagline || 'Independent Music Producer & Audio Engineer',
      currency: rawSettings.currency || 'RWF',
      timezone: rawSettings.timezone || 'Africa/Kigali',
      contact_email: rawSettings.contact_email || 'studio@asapsky.rw',
      contact_phone: rawSettings.contact_phone || '+250 788 000 000',
      location: rawSettings.location || 'Kigali, Rwanda',
      socials: rawSettings.socials || {},
      promotional_banner: rawSettings.promotional_banner || null,
      booking_notice: rawSettings.booking_notice || 'All sessions require administrative confirmation.',
      integrations: getExternalIntegrationStatus(),
    };

    return res.status(200).json({
      beats,
      kits,
      categories: categoriesRes.data || [],
      services: servicesRes.data || [],
      siteContent: contentMap,
      settings: publicSettings,
    });
  } catch (err) {
    console.error('Public catalog API error:', err);
    return res.status(500).json({ error: err.message || 'Failed to load catalog.' });
  }
}
