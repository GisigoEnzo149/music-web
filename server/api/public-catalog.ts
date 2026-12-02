import { db } from '../lib/client.js'
import type { ApiRequest, ApiResponse } from './context.js'
import { getExternalIntegrationStatus, sanitizePublicBeat, sanitizePublicKit, setCors } from './helpers.js'

/**
 * Everything the public pages read.
 *
 *   GET  ?type=init           beats, kits, categories, services, site content, settings
 *   GET  ?type=beat&slug=...  one beat with its licences, plus related beats
 *   GET  ?type=kit&slug=...   one kit, plus related kits
 *   POST { action: 'record_play', beat_id }   counts a play
 *
 * Only published rows are returned, and only after the private file paths
 * have been removed.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
    if (req.method === 'POST') {
      const { action, beat_id } = req.body || {}
      if (action === 'record_play' && beat_id) {
        // Counted in the database, so plays from several listeners at once add up.
        await db
          .from('beats')
          .eq('id', Number(beat_id))
          .eq('status', 'published')
          .increment('play_count', 1)
        return res.status(200).json({ ok: true })
      }
      return res.status(400).json({ error: 'Invalid public action.' })
    }

    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' })
    }

    const { type = 'init', slug } = req.query || {}

    if (type === 'beat' && slug) {
      const { data: beat, error } = await db
        .from('beats')
        .select('*')
        .eq('slug', String(slug))
        .eq('status', 'published')
        .maybeSingle()
      if (error) throw error
      if (!beat) return res.status(404).json({ error: 'Beat not found.' })

      const { data: licenses } = await db
        .from('beat_licenses')
        .select('*')
        .eq('beat_id', beat.id)
        .order('sort_order', { ascending: true })

      const { data: relatedRaw } = await db
        .from('beats')
        .select('*')
        .eq('status', 'published')
        .neq('id', beat.id)
        .limit(4)

      const relatedIds = (relatedRaw || []).map((related) => related.id)
      let relatedLicenses: typeof licenses = []
      if (relatedIds.length > 0) {
        const { data } = await db.from('beat_licenses').select('*').in('beat_id', relatedIds)
        relatedLicenses = data || []
      }

      return res.status(200).json({
        beat: sanitizePublicBeat(beat, licenses || []),
        related: (relatedRaw || []).map((related) => sanitizePublicBeat(related, relatedLicenses)),
      })
    }

    if (type === 'kit' && slug) {
      const { data: kit, error } = await db
        .from('sound_kits')
        .select('*')
        .eq('slug', String(slug))
        .eq('status', 'published')
        .maybeSingle()
      if (error) throw error
      if (!kit) return res.status(404).json({ error: 'Sound kit not found.' })

      const { data: relatedRaw } = await db
        .from('sound_kits')
        .select('*')
        .eq('status', 'published')
        .neq('id', kit.id)
        .limit(4)

      return res.status(200).json({
        kit: sanitizePublicKit(kit),
        related: (relatedRaw || []).map((related) => sanitizePublicKit(related)),
      })
    }

    const [beatsRes, licensesRes, kitsRes, categoriesRes, servicesRes, contentRes, settingsRes] = await Promise.all([
      db.from('beats').select('*').eq('status', 'published').order('created_at', { ascending: false }),
      db.from('beat_licenses').select('*').order('sort_order', { ascending: true }),
      db.from('sound_kits').select('*').eq('status', 'published').order('created_at', { ascending: false }),
      db.from('categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      db.from('services').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      db.from('site_content').select('*'),
      db.from('site_settings').select('*').eq('setting_key', 'general').maybeSingle(),
    ])

    if (beatsRes.error) throw beatsRes.error
    if (kitsRes.error) throw kitsRes.error

    const allLicenses = licensesRes.data || []
    const beats = (beatsRes.data || []).map((beat) => sanitizePublicBeat(beat, allLicenses))
    const kits = (kitsRes.data || []).map((kit) => sanitizePublicKit(kit))

    const contentMap: Record<string, unknown> = {}
    for (const row of contentRes.data || []) {
      contentMap[row.section_key] = row.content
    }

    // Download limits and other operational settings stay private.
    const rawSettings = settingsRes.data?.settings || {}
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
    }

    return res.status(200).json({
      beats,
      kits,
      categories: categoriesRes.data || [],
      services: servicesRes.data || [],
      siteContent: contentMap,
      settings: publicSettings,
    })
  } catch (error) {
    console.error('Public catalog API error:', error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load catalog.' })
  }
}
