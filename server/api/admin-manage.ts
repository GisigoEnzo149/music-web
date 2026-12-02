import { db } from '../lib/client.js'
import type { ApiRequest, ApiResponse } from './context.js'
import { generateToken, getExternalIntegrationStatus, buildPurchaseEmailHtml, getClientIp, logAdminActivity, setCors, slugify, verifyAdminRequest } from './helpers.js'

/**
 * Every administration screen behind one endpoint:
 *
 *   GET    ?resource=overview           dashboard numbers, charts, recent rows
 *   GET    ?resource=beats[&id]         beats with their licence tiers
 *   GET    ?resource=kits[&id]          sound kits
 *   GET    ?resource=categories         catalogue categories
 *   GET    ?resource=license_templates  reusable licence tiers
 *   GET    ?resource=orders             orders with items and download links
 *   GET    ?resource=payments           payment transactions
 *   GET    ?resource=customers          customers derived from orders and bookings
 *   GET    ?resource=deliveries         e-mail records and download links
 *   GET    ?resource=content            page content and engineering services
 *   GET    ?resource=settings           store settings and integration status
 *   GET    ?resource=activity           last 200 audit log entries
 *
 * POST and PUT write (create, update, quick status changes, duplicate) and
 * DELETE removes where the interface offers it. A product with historical
 * orders is archived rather than deleted, so old receipts keep their record.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()

  const auth = await verifyAdminRequest(req)
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error, code: auth.code })

  const username = auth.admin.username
  const ip = getClientIp(req)
  const resource = req.query?.resource || req.body?.resource

  try {
    // -----------------------------------------------------------------------
    // 1. Dashboard
    // -----------------------------------------------------------------------
    if (resource === 'overview') {
      const days = Number(req.query?.days || 30)
      const sinceDate = new Date(Date.now() - days * 86400 * 1000).toISOString()

      const [beatsRes, kitsRes, ordersRes, paymentsRes, bookingsRes, deliveriesRes, logsRes] = await Promise.all([
        db.from('beats').select('id, title, genre, starting_price_rwf, status, artwork_url, created_at'),
        db.from('sound_kits').select('id, title, category_name, price_rwf, status, artwork_url, created_at'),
        db.from('orders').select('*').order('created_at', { ascending: false }),
        db.from('payments').select('*').order('created_at', { ascending: false }),
        db.from('bookings').select('*').order('created_at', { ascending: false }),
        db.from('email_deliveries').select('*').order('created_at', { ascending: false }),
        db.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(15),
      ])

      const beats = beatsRes.data || []
      const kits = kitsRes.data || []
      const orders = ordersRes.data || []
      const payments = paymentsRes.data || []
      const bookings = bookingsRes.data || []
      const deliveries = deliveriesRes.data || []

      const verifiedPayments = payments.filter((payment) => payment.status === 'Successful')
      const pendingPayments = payments.filter((payment) => payment.status === 'Pending')
      const verifiedRevenueRwf = verifiedPayments.reduce((sum, payment) => sum + Number(payment.amount_rwf || 0), 0)
      const pendingAmountRwf = pendingPayments.reduce((sum, payment) => sum + Number(payment.amount_rwf || 0), 0)

      // One bucket per day for the last two weeks, for the chart.
      const dayBuckets: Record<string, { date: string; verified_revenue: number; orders: number; bookings: number }> = {}
      for (let i = Math.min(days, 14) - 1; i >= 0; i -= 1) {
        const date = new Date(Date.now() - i * 86400 * 1000).toISOString().slice(0, 10)
        dayBuckets[date] = { date, verified_revenue: 0, orders: 0, bookings: 0 }
      }
      for (const order of orders) {
        const date = (order.created_at || '').slice(0, 10)
        if (dayBuckets[date]) dayBuckets[date].orders += 1
      }
      for (const payment of verifiedPayments) {
        const date = (payment.verified_at || payment.created_at || '').slice(0, 10)
        if (dayBuckets[date]) dayBuckets[date].verified_revenue += Number(payment.amount_rwf || 0)
      }
      for (const booking of bookings) {
        const date = (booking.created_at || '').slice(0, 10)
        if (dayBuckets[date]) dayBuckets[date].bookings += 1
      }

      return res.status(200).json({
        stats: {
          total_beats: beats.length,
          published_beats: beats.filter((beat) => beat.status === 'published').length,
          draft_beats: beats.filter((beat) => beat.status === 'draft').length,
          total_kits: kits.length,
          published_kits: kits.filter((kit) => kit.status === 'published').length,
          total_orders: orders.length,
          window_orders: orders.filter((order) => order.created_at >= sinceDate).length,
          successful_payments: verifiedPayments.length,
          verified_revenue_rwf: verifiedRevenueRwf,
          pending_payments: pendingPayments.length,
          pending_amount_rwf: pendingAmountRwf,
          pending_bookings: bookings.filter((booking) => booking.status === 'Pending').length,
          failed_deliveries: deliveries.filter(
            (delivery) => delivery.status === 'Failed' || delivery.status.startsWith('Blocked'),
          ).length,
        },
        series: Object.values(dayBuckets),
        recent_orders: orders.slice(0, 6),
        recent_bookings: bookings.slice(0, 6),
        recent_products: [
          ...beats.map((beat) => ({ ...beat, product_type: 'Beat', price_rwf: beat.starting_price_rwf })),
          ...kits.map((kit) => ({ ...kit, product_type: 'Sound Kit' })),
        ]
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, 6),
        recent_activity: logsRes.data || [],
        integrations: getExternalIntegrationStatus(),
      })
    }

    // -----------------------------------------------------------------------
    // 2. Beats and their licence tiers
    // -----------------------------------------------------------------------
    if (resource === 'beats') {
      if (req.method === 'GET') {
        const { id } = req.query || {}
        if (id) {
          const { data: beat, error } = await db.from('beats').select('*').eq('id', Number(id)).maybeSingle()
          if (error || !beat) return res.status(404).json({ error: 'Beat not found.' })
          const { data: licenses } = await db
            .from('beat_licenses')
            .select('*')
            .eq('beat_id', beat.id)
            .order('sort_order', { ascending: true })
          return res.status(200).json({ ...beat, licenses: licenses || [] })
        }

        const [beatsRes, licensesRes] = await Promise.all([
          db.from('beats').select('*').order('created_at', { ascending: false }),
          db.from('beat_licenses').select('*').order('sort_order', { ascending: true }),
        ])
        if (beatsRes.error) throw beatsRes.error
        const allLicenses = licensesRes.data || []
        const list = (beatsRes.data || []).map((beat) => ({
          ...beat,
          licenses: allLicenses.filter((license) => license.beat_id === beat.id),
        }))
        return res.status(200).json(list)
      }

      if (req.method === 'POST') {
        const { action, beat_id, beat = {}, licenses = [] } = req.body || {}

        if (action === 'duplicate' && beat_id) {
          const { data: original } = await db.from('beats').select('*').eq('id', Number(beat_id)).single()
          if (!original) return res.status(404).json({ error: 'Beat not found.' })
          const { data: originalLicenses } = await db
            .from('beat_licenses')
            .select('*')
            .eq('beat_id', original.id)

          const nowIso = new Date().toISOString()
          const { id: _ignored, ...rest } = original
          const { data: cloned, error: cloneError } = await db
            .from('beats')
            .insert({
              ...rest,
              title: `${original.title} (Copy)`,
              slug: `${original.slug}-copy-${Date.now().toString(36)}`,
              status: 'draft',
              is_exclusive_sold: false,
              play_count: 0,
              created_at: nowIso,
              updated_at: nowIso,
            })
            .select('*')
            .single()
          if (cloneError) throw cloneError

          if (originalLicenses && originalLicenses.length > 0) {
            await db.from('beat_licenses').insert(
              originalLicenses.map(({ id: _licenseId, ...license }) => ({
                ...license,
                beat_id: cloned.id,
                is_sold: false,
                created_at: nowIso,
              })),
            )
          }

          await logAdminActivity(
            { username, action: `Duplicated beat "${original.title}"`, entityType: 'beat', entityId: cloned.id, ip },
            db,
          )
          return res.status(201).json(cloned)
        }

        if (!beat.title?.trim() || !beat.genre?.trim() || !beat.bpm || !beat.musical_key?.trim()) {
          return res.status(400).json({ error: 'Beat title, genre, BPM, and musical key are required.' })
        }

        const enabledPrices = (licenses as { is_enabled?: boolean; price_rwf?: unknown }[])
          .filter((license) => license.is_enabled !== false)
          .map((license) => Number(license.price_rwf) || 0)
          .filter((price) => price > 0)
        const startingPrice =
          enabledPrices.length > 0 ? Math.min(...enabledPrices) : Number(beat.starting_price_rwf) || 25000

        let slug = slugify(beat.slug || beat.title)
        const { data: slugTaken } = await db.from('beats').select('id').eq('slug', slug).maybeSingle()
        if (slugTaken) slug = `${slug}-${Date.now().toString(36)}`

        const nowIso = new Date().toISOString()
        const { data: created, error: createError } = await db
          .from('beats')
          .insert({
            title: beat.title.trim(),
            slug,
            producer_name: beat.producer_name?.trim() || 'A$AP Sky',
            description: beat.description || '',
            genre: beat.genre.trim(),
            subgenre: beat.subgenre || '',
            bpm: Number(beat.bpm),
            musical_key: beat.musical_key.trim(),
            duration_seconds: Number(beat.duration_seconds) || 150,
            duration_label: beat.duration_label || '2:30',
            mood: beat.mood || '',
            tags: Array.isArray(beat.tags) ? beat.tags : [],
            artwork_url: beat.artwork_url || '',
            preview_audio_url: beat.preview_audio_url || '',
            waveform_peaks: Array.isArray(beat.waveform_peaks) ? beat.waveform_peaks : [],
            audio_source: beat.audio_source || 'native',
            soundcloud_url: beat.soundcloud_url || '',
            soundcloud_embed_enabled: Boolean(beat.soundcloud_embed_enabled),
            soundcloud_display_mode: beat.soundcloud_display_mode || 'visual',
            private_master_path: beat.private_master_path || '',
            private_master_filename: beat.private_master_filename || '',
            private_master_size: Number(beat.private_master_size) || 0,
            private_additional_files: Array.isArray(beat.private_additional_files)
              ? beat.private_additional_files
              : [],
            starting_price_rwf: startingPrice,
            is_featured: Boolean(beat.is_featured),
            featured_order: Number(beat.featured_order) || 0,
            is_available: beat.is_available !== false,
            is_exclusive_sold: false,
            status: beat.status || 'draft',
            play_count: 0,
            created_at: nowIso,
            updated_at: nowIso,
          })
          .select('*')
          .single()
        if (createError) throw createError

        if (Array.isArray(licenses) && licenses.length > 0) {
          await db.from('beat_licenses').insert(
            licenses.map((license: Record<string, unknown>, index: number) => ({
              beat_id: created.id,
              name: license.name || 'Standard License',
              tier_type: license.tier_type || 'Basic',
              price_rwf: Number(license.price_rwf) || 25000,
              description: license.description || '',
              usage_permissions: license.usage_permissions || '',
              commercial_permissions: license.commercial_permissions || '',
              streaming_limit: license.streaming_limit || '',
              distribution_limit: license.distribution_limit || '',
              monetization_allowed: license.monetization_allowed !== false,
              credit_requirement: license.credit_requirement || 'Prod. by A$AP Sky',
              is_exclusive: Boolean(license.is_exclusive || license.tier_type === 'Exclusive'),
              delivery_formats: license.delivery_formats || 'MP3 + WAV',
              delivery_file_keys: Array.isArray(license.delivery_file_keys) ? license.delivery_file_keys : [],
              full_terms: license.full_terms || '',
              is_enabled: license.is_enabled !== false,
              is_sold: false,
              sort_order: index,
              created_at: nowIso,
            })),
          )
        }

        await logAdminActivity(
          {
            username,
            action: `${created.status === 'published' ? 'Published' : 'Saved draft'} beat "${created.title}"`,
            entityType: 'beat',
            entityId: created.id,
            ip,
          },
          db,
        )
        return res.status(201).json(created)
      }

      if (req.method === 'PUT') {
        const { id, beat = {}, licenses, quick_status } = req.body || {}
        if (!id) return res.status(400).json({ error: 'Beat ID is required.' })
        const nowIso = new Date().toISOString()

        if (quick_status !== undefined) {
          if (!['draft', 'published', 'archived'].includes(quick_status)) {
            return res.status(400).json({ error: 'Invalid beat status.' })
          }
          const { data: updated, error } = await db
            .from('beats')
            .update({ status: quick_status, updated_at: nowIso })
            .eq('id', Number(id))
            .select('*')
            .single()
          if (error) throw error

          await logAdminActivity(
            {
              username,
              action: `Changed beat "${updated.title}" status to ${quick_status}`,
              entityType: 'beat',
              entityId: updated.id,
              ip,
            },
            db,
          )
          return res.status(200).json(updated)
        }

        let startingPrice = Number(beat.starting_price_rwf) || 25000
        if (Array.isArray(licenses) && licenses.length > 0) {
          const enabledPrices = licenses
            .filter((license: { is_enabled?: boolean; is_sold?: boolean; price_rwf?: unknown }) => {
              return license.is_enabled !== false && !license.is_sold
            })
            .map((license: { price_rwf?: unknown }) => Number(license.price_rwf) || 0)
            .filter((price: number) => price > 0)
          if (enabledPrices.length > 0) startingPrice = Math.min(...enabledPrices)
        }

        const updates: Record<string, unknown> = {
          title: beat.title?.trim(),
          slug: slugify(beat.slug || beat.title),
          producer_name: beat.producer_name || 'A$AP Sky',
          description: beat.description ?? '',
          genre: beat.genre,
          subgenre: beat.subgenre ?? '',
          bpm: Number(beat.bpm),
          musical_key: beat.musical_key,
          duration_seconds: Number(beat.duration_seconds) || 150,
          duration_label: beat.duration_label || '2:30',
          mood: beat.mood ?? '',
          tags: Array.isArray(beat.tags) ? beat.tags : [],
          artwork_url: beat.artwork_url ?? '',
          preview_audio_url: beat.preview_audio_url ?? '',
          waveform_peaks: Array.isArray(beat.waveform_peaks) ? beat.waveform_peaks : [],
          audio_source: beat.audio_source || 'native',
          soundcloud_url: beat.soundcloud_url ?? '',
          soundcloud_embed_enabled: Boolean(beat.soundcloud_embed_enabled),
          soundcloud_display_mode: beat.soundcloud_display_mode || 'visual',
          private_master_path: beat.private_master_path ?? '',
          private_master_filename: beat.private_master_filename ?? '',
          private_master_size: Number(beat.private_master_size) || 0,
          private_additional_files: Array.isArray(beat.private_additional_files)
            ? beat.private_additional_files
            : [],
          starting_price_rwf: startingPrice,
          is_featured: Boolean(beat.is_featured),
          featured_order: Number(beat.featured_order) || 0,
          is_available: beat.is_available !== false,
          status: beat.status || 'draft',
          updated_at: nowIso,
        }

        const { data: updated, error: updateError } = await db
          .from('beats')
          .update(updates)
          .eq('id', Number(id))
          .select('*')
          .single()
        if (updateError) throw updateError

        // The licence list is replaced as a whole. Past orders keep their own
        // snapshot of the terms they were sold under.
        if (Array.isArray(licenses)) {
          await db.from('beat_licenses').delete().eq('beat_id', updated.id)
          if (licenses.length > 0) {
            await db.from('beat_licenses').insert(
              licenses.map((license: Record<string, unknown>, index: number) => ({
                beat_id: updated.id,
                name: license.name || 'License',
                tier_type: license.tier_type || 'Basic',
                price_rwf: Number(license.price_rwf) || 25000,
                description: license.description || '',
                usage_permissions: license.usage_permissions || '',
                commercial_permissions: license.commercial_permissions || '',
                streaming_limit: license.streaming_limit || '',
                distribution_limit: license.distribution_limit || '',
                monetization_allowed: license.monetization_allowed !== false,
                credit_requirement: license.credit_requirement || 'Prod. by A$AP Sky',
                is_exclusive: Boolean(license.is_exclusive || license.tier_type === 'Exclusive'),
                delivery_formats: license.delivery_formats || 'MP3 + WAV',
                delivery_file_keys: Array.isArray(license.delivery_file_keys) ? license.delivery_file_keys : [],
                full_terms: license.full_terms || '',
                is_enabled: license.is_enabled !== false,
                is_sold: Boolean(license.is_sold),
                sort_order: index,
                created_at: nowIso,
              })),
            )
          }
        }

        await logAdminActivity(
          {
            username,
            action: `Updated beat "${updated.title}" (${updated.status})`,
            entityType: 'beat',
            entityId: updated.id,
            ip,
          },
          db,
        )
        return res.status(200).json(updated)
      }

      if (req.method === 'DELETE') {
        const { id } = req.body || {}
        if (!id) return res.status(400).json({ error: 'Beat ID is required.' })

        // A beat someone has bought is archived so their receipt still matches.
        const { data: hasOrders } = await db
          .from('order_items')
          .select('id')
          .eq('item_type', 'beat')
          .eq('product_id', Number(id))
          .limit(1)

        if (hasOrders && hasOrders.length > 0) {
          await db
            .from('beats')
            .update({ status: 'archived', is_available: false, updated_at: new Date().toISOString() })
            .eq('id', Number(id))
          return res.status(200).json({
            ok: true,
            archived: true,
            message: 'Beat has historical customer purchases and was safely archived instead of deleted.',
          })
        }

        await db.from('beats').delete().eq('id', Number(id))
        await logAdminActivity(
          { username, action: `Deleted beat #${id}`, entityType: 'beat', entityId: id, ip },
          db,
        )
        return res.status(200).json({ ok: true })
      }
    }

    // -----------------------------------------------------------------------
    // 3. Sound kits
    // -----------------------------------------------------------------------
    if (resource === 'kits') {
      if (req.method === 'GET') {
        const { id } = req.query || {}
        if (id) {
          const { data: kit, error } = await db.from('sound_kits').select('*').eq('id', Number(id)).maybeSingle()
          if (error || !kit) return res.status(404).json({ error: 'Sound kit not found.' })
          return res.status(200).json(kit)
        }
        const { data, error } = await db.from('sound_kits').select('*').order('created_at', { ascending: false })
        if (error) throw error
        return res.status(200).json(data || [])
      }

      if (req.method === 'POST') {
        const { action, kit_id, kit = {} } = req.body || {}

        if (action === 'duplicate' && kit_id) {
          const { data: original } = await db.from('sound_kits').select('*').eq('id', Number(kit_id)).single()
          if (!original) return res.status(404).json({ error: 'Sound kit not found.' })

          const nowIso = new Date().toISOString()
          const { id: _ignored, ...rest } = original
          const { data: cloned, error: cloneError } = await db
            .from('sound_kits')
            .insert({
              ...rest,
              title: `${original.title} (Copy)`,
              slug: `${original.slug}-copy-${Date.now().toString(36)}`,
              status: 'draft',
              created_at: nowIso,
              updated_at: nowIso,
            })
            .select('*')
            .single()
          if (cloneError) throw cloneError

          await logAdminActivity(
            { username, action: `Duplicated sound kit "${original.title}"`, entityType: 'kit', entityId: cloned.id, ip },
            db,
          )
          return res.status(201).json(cloned)
        }

        if (!kit.title?.trim() || !kit.category_name?.trim() || kit.price_rwf === undefined) {
          return res.status(400).json({ error: 'Kit name, category, and RWF price are required.' })
        }

        let slug = slugify(kit.slug || kit.title)
        const { data: slugTaken } = await db.from('sound_kits').select('id').eq('slug', slug).maybeSingle()
        if (slugTaken) slug = `${slug}-${Date.now().toString(36)}`

        const nowIso = new Date().toISOString()
        const { data: created, error: createError } = await db
          .from('sound_kits')
          .insert({
            title: kit.title.trim(),
            slug,
            creator: kit.creator?.trim() || 'A$AP Sky',
            category_id: kit.category_id ? Number(kit.category_id) : null,
            category_name: kit.category_name.trim(),
            subcategory: kit.subcategory || '',
            short_description: kit.short_description || '',
            description: kit.description || '',
            price_rwf: Number(kit.price_rwf) || 0,
            artwork_url: kit.artwork_url || '',
            demo_audio_url: kit.demo_audio_url || '',
            demo_waveform_peaks: Array.isArray(kit.demo_waveform_peaks) ? kit.demo_waveform_peaks : [],
            demo_duration_seconds: Number(kit.demo_duration_seconds) || 0,
            private_files: Array.isArray(kit.private_files) ? kit.private_files : [],
            contents_list: Array.isArray(kit.contents_list) ? kit.contents_list : [],
            sample_count: Number(kit.sample_count) || 0,
            file_formats: kit.file_formats || '24-Bit WAV, MIDI',
            compatibility: kit.compatibility || 'All Major DAWs (FL Studio, Ableton, Logic Pro)',
            file_size_label: kit.file_size_label || '',
            version: kit.version || '1.0',
            tags: Array.isArray(kit.tags) ? kit.tags : [],
            is_featured: Boolean(kit.is_featured),
            featured_order: Number(kit.featured_order) || 0,
            is_available: kit.is_available !== false,
            status: kit.status || 'draft',
            created_at: nowIso,
            updated_at: nowIso,
          })
          .select('*')
          .single()
        if (createError) throw createError

        await logAdminActivity(
          {
            username,
            action: `${created.status === 'published' ? 'Published' : 'Saved draft'} kit "${created.title}"`,
            entityType: 'kit',
            entityId: created.id,
            ip,
          },
          db,
        )
        return res.status(201).json(created)
      }

      if (req.method === 'PUT') {
        const { id, kit = {}, quick_status } = req.body || {}
        if (!id) return res.status(400).json({ error: 'Kit ID is required.' })
        const nowIso = new Date().toISOString()

        if (quick_status !== undefined) {
          if (!['draft', 'published', 'archived'].includes(quick_status)) {
            return res.status(400).json({ error: 'Invalid kit status.' })
          }
          const { data: updated, error } = await db
            .from('sound_kits')
            .update({ status: quick_status, updated_at: nowIso })
            .eq('id', Number(id))
            .select('*')
            .single()
          if (error) throw error

          await logAdminActivity(
            {
              username,
              action: `Changed kit "${updated.title}" status to ${quick_status}`,
              entityType: 'kit',
              entityId: updated.id,
              ip,
            },
            db,
          )
          return res.status(200).json(updated)
        }

        const updates: Record<string, unknown> = {
          title: kit.title?.trim(),
          slug: slugify(kit.slug || kit.title),
          creator: kit.creator || 'A$AP Sky',
          category_id: kit.category_id ? Number(kit.category_id) : null,
          category_name: kit.category_name,
          subcategory: kit.subcategory ?? '',
          short_description: kit.short_description ?? '',
          description: kit.description ?? '',
          price_rwf: Number(kit.price_rwf) || 0,
          artwork_url: kit.artwork_url ?? '',
          demo_audio_url: kit.demo_audio_url ?? '',
          demo_waveform_peaks: Array.isArray(kit.demo_waveform_peaks) ? kit.demo_waveform_peaks : [],
          demo_duration_seconds: Number(kit.demo_duration_seconds) || 0,
          private_files: Array.isArray(kit.private_files) ? kit.private_files : [],
          contents_list: Array.isArray(kit.contents_list) ? kit.contents_list : [],
          sample_count: Number(kit.sample_count) || 0,
          file_formats: kit.file_formats ?? '',
          compatibility: kit.compatibility ?? '',
          file_size_label: kit.file_size_label ?? '',
          version: kit.version || '1.0',
          tags: Array.isArray(kit.tags) ? kit.tags : [],
          is_featured: Boolean(kit.is_featured),
          featured_order: Number(kit.featured_order) || 0,
          is_available: kit.is_available !== false,
          status: kit.status || 'draft',
          updated_at: nowIso,
        }

        const { data: updated, error: updateError } = await db
          .from('sound_kits')
          .update(updates)
          .eq('id', Number(id))
          .select('*')
          .single()
        if (updateError) throw updateError

        await logAdminActivity(
          {
            username,
            action: `Updated sound kit "${updated.title}" (${updated.status})`,
            entityType: 'kit',
            entityId: updated.id,
            ip,
          },
          db,
        )
        return res.status(200).json(updated)
      }

      if (req.method === 'DELETE') {
        const { id } = req.body || {}
        if (!id) return res.status(400).json({ error: 'Kit ID is required.' })

        const { data: hasOrders } = await db
          .from('order_items')
          .select('id')
          .eq('item_type', 'kit')
          .eq('product_id', Number(id))
          .limit(1)

        if (hasOrders && hasOrders.length > 0) {
          await db
            .from('sound_kits')
            .update({ status: 'archived', is_available: false, updated_at: new Date().toISOString() })
            .eq('id', Number(id))
          return res.status(200).json({
            ok: true,
            archived: true,
            message: 'Sound kit has historical customer orders and was safely archived instead of deleted.',
          })
        }

        await db.from('sound_kits').delete().eq('id', Number(id))
        await logAdminActivity(
          { username, action: `Deleted sound kit #${id}`, entityType: 'kit', entityId: id, ip },
          db,
        )
        return res.status(200).json({ ok: true })
      }
    }

    // -----------------------------------------------------------------------
    // 4. Categories
    // -----------------------------------------------------------------------
    if (resource === 'categories') {
      if (req.method === 'GET') {
        const { data, error } = await db.from('categories').select('*').order('sort_order', { ascending: true })
        if (error) throw error
        return res.status(200).json(data || [])
      }

      if (req.method === 'POST') {
        const { name, type = 'kit', description = '', sort_order = 0 } = req.body || {}
        if (!name?.trim()) return res.status(400).json({ error: 'Category name is required.' })
        if (!['kit', 'beat_genre'].includes(type)) {
          return res.status(400).json({ error: 'Category type must be "kit" or "beat_genre".' })
        }

        const { data, error: createError } = await db
          .from('categories')
          .insert({
            name: name.trim(),
            slug: slugify(name),
            type,
            description,
            sort_order: Number(sort_order) || 0,
            is_active: true,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single()
        if (createError) throw createError

        await logAdminActivity(
          { username, action: `Created category "${data.name}"`, entityType: 'category', entityId: data.id, ip },
          db,
        )
        return res.status(201).json(data)
      }

      if (req.method === 'PUT') {
        const { id, name, description, sort_order, is_active } = req.body || {}
        if (!id) return res.status(400).json({ error: 'Category ID is required.' })

        const updates: Record<string, unknown> = {}
        if (name !== undefined) {
          updates.name = String(name).trim()
          updates.slug = slugify(name)
        }
        if (description !== undefined) updates.description = description
        if (sort_order !== undefined) updates.sort_order = Number(sort_order)
        if (is_active !== undefined) updates.is_active = Boolean(is_active)

        const { data, error: updateError } = await db
          .from('categories')
          .update(updates)
          .eq('id', Number(id))
          .select('*')
          .single()
        if (updateError) throw updateError

        await logAdminActivity(
          { username, action: `Updated category "${data.name}"`, entityType: 'category', entityId: data.id, ip },
          db,
        )
        return res.status(200).json(data)
      }
    }

    // -----------------------------------------------------------------------
    // 5. Reusable licence templates
    // -----------------------------------------------------------------------
    if (resource === 'license_templates') {
      if (req.method === 'GET') {
        const { data, error } = await db
          .from('license_templates')
          .select('*')
          .order('sort_order', { ascending: true })
        if (error) throw error
        return res.status(200).json(data || [])
      }

      if (req.method === 'POST') {
        const template = req.body?.template || req.body || {}
        if (!template.name?.trim() || !template.default_price_rwf) {
          return res.status(400).json({ error: 'Template name and default RWF price are required.' })
        }

        const { data, error: createError } = await db
          .from('license_templates')
          .insert({
            name: template.name.trim(),
            tier_type: template.tier_type || 'Basic',
            default_price_rwf: Number(template.default_price_rwf),
            description: template.description || '',
            usage_permissions: template.usage_permissions || '',
            commercial_permissions: template.commercial_permissions || '',
            streaming_limit: template.streaming_limit || '',
            distribution_limit: template.distribution_limit || '',
            monetization_allowed: template.monetization_allowed !== false,
            credit_requirement: template.credit_requirement || 'Prod. by A$AP Sky',
            is_exclusive: Boolean(template.is_exclusive || template.tier_type === 'Exclusive'),
            delivery_formats: template.delivery_formats || 'MP3 + WAV',
            full_terms: template.full_terms || '',
            is_active: template.is_active !== false,
            sort_order: Number(template.sort_order) || 0,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single()
        if (createError) throw createError

        await logAdminActivity(
          {
            username,
            action: `Created license template "${data.name}"`,
            entityType: 'license_template',
            entityId: data.id,
            ip,
          },
          db,
        )
        return res.status(201).json(data)
      }

      if (req.method === 'PUT') {
        const { id, template = {} } = req.body || {}
        if (!id) return res.status(400).json({ error: 'Template ID is required.' })

        const { data, error: updateError } = await db
          .from('license_templates')
          .update({
            name: template.name?.trim(),
            tier_type: template.tier_type,
            default_price_rwf: Number(template.default_price_rwf),
            description: template.description ?? '',
            usage_permissions: template.usage_permissions ?? '',
            commercial_permissions: template.commercial_permissions ?? '',
            streaming_limit: template.streaming_limit ?? '',
            distribution_limit: template.distribution_limit ?? '',
            monetization_allowed: template.monetization_allowed !== false,
            credit_requirement: template.credit_requirement ?? '',
            is_exclusive: Boolean(template.is_exclusive || template.tier_type === 'Exclusive'),
            delivery_formats: template.delivery_formats ?? '',
            full_terms: template.full_terms ?? '',
            is_active: template.is_active !== false,
            sort_order: Number(template.sort_order) || 0,
          })
          .eq('id', Number(id))
          .select('*')
          .single()
        if (updateError) throw updateError

        await logAdminActivity(
          {
            username,
            action: `Updated license template "${data.name}"`,
            entityType: 'license_template',
            entityId: data.id,
            ip,
          },
          db,
        )
        return res.status(200).json(data)
      }

      if (req.method === 'DELETE') {
        const { id } = req.body || {}
        if (!id) return res.status(400).json({ error: 'Template ID is required.' })
        await db.from('license_templates').delete().eq('id', Number(id))
        await logAdminActivity(
          { username, action: `Deleted license template #${id}`, entityType: 'license_template', entityId: id, ip },
          db,
        )
        return res.status(200).json({ ok: true })
      }
    }

    // -----------------------------------------------------------------------
    // 6. Orders, payments and derived customers
    // -----------------------------------------------------------------------
    if (resource === 'orders') {
      const [ordersRes, itemsRes, tokensRes] = await Promise.all([
        db.from('orders').select('*').order('created_at', { ascending: false }),
        db.from('order_items').select('*'),
        db.from('download_tokens').select('*'),
      ])
      if (ordersRes.error) throw ordersRes.error
      const items = itemsRes.data || []
      const tokens = tokensRes.data || []
      const enriched = (ordersRes.data || []).map((order) => ({
        ...order,
        items: items.filter((item) => item.order_id === order.id),
        download_tokens: tokens.filter((token) => token.order_id === order.id),
      }))
      return res.status(200).json(enriched)
    }

    if (resource === 'payments') {
      const { data, error } = await db.from('payments').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return res.status(200).json(data || [])
    }

    if (resource === 'customers') {
      const [ordersRes, bookingsRes] = await Promise.all([
        db.from('orders').select('*').order('created_at', { ascending: false }),
        db.from('bookings').select('*').order('created_at', { ascending: false }),
      ])

      const customerMap = new Map<
        string,
        {
          email: string
          name: string
          phone: string
          country: string
          orders: unknown[]
          bookings: unknown[]
          verified_spend_rwf: number
          last_activity_at: string
        }
      >()

      for (const order of ordersRes.data || []) {
        const key = (order.customer_email || '').toLowerCase()
        if (!key) continue
        const entry = customerMap.get(key) || {
          email: key,
          name: order.customer_name,
          phone: order.customer_phone || '',
          country: order.customer_country || 'Rwanda',
          orders: [] as unknown[],
          bookings: [] as unknown[],
          verified_spend_rwf: 0,
          last_activity_at: order.created_at,
        }
        entry.orders.push(order)
        if (order.payment_status === 'Successful') entry.verified_spend_rwf += Number(order.total_rwf || 0)
        if (new Date(order.created_at).getTime() > new Date(entry.last_activity_at).getTime()) {
          entry.last_activity_at = order.created_at
        }
        customerMap.set(key, entry)
      }

      for (const booking of bookingsRes.data || []) {
        const key = (booking.customer_email || '').toLowerCase()
        if (!key) continue
        const entry = customerMap.get(key) || {
          email: key,
          name: booking.customer_name,
          phone: booking.customer_phone || '',
          country: 'Rwanda',
          orders: [] as unknown[],
          bookings: [] as unknown[],
          verified_spend_rwf: 0,
          last_activity_at: booking.created_at,
        }
        if (!entry.phone && booking.customer_phone) entry.phone = booking.customer_phone
        entry.bookings.push(booking)
        if (new Date(booking.created_at).getTime() > new Date(entry.last_activity_at).getTime()) {
          entry.last_activity_at = booking.created_at
        }
        customerMap.set(key, entry)
      }

      const list = Array.from(customerMap.values()).sort(
        (a, b) => new Date(b.last_activity_at).getTime() - new Date(a.last_activity_at).getTime(),
      )
      return res.status(200).json(list)
    }

    // -----------------------------------------------------------------------
    // 7. E-mail records and download links
    // -----------------------------------------------------------------------
    if (resource === 'deliveries') {
      if (req.method === 'GET') {
        const [emailsRes, tokensRes] = await Promise.all([
          db.from('email_deliveries').select('*').order('created_at', { ascending: false }),
          db.from('download_tokens').select('*').order('created_at', { ascending: false }),
        ])
        return res.status(200).json({
          emails: emailsRes.data || [],
          tokens: tokensRes.data || [],
          integrations: getExternalIntegrationStatus(),
        })
      }

      if (req.method === 'POST') {
        const { action, email_id, token_id, order_id } = req.body || {}
        const nowIso = new Date().toISOString()
        const integration = getExternalIntegrationStatus()

        if (action === 'resend_email' && email_id) {
          const { data: record } = await db
            .from('email_deliveries')
            .select('*')
            .eq('id', Number(email_id))
            .maybeSingle()
          if (!record) return res.status(404).json({ error: 'Email delivery record not found.' })

          const nextStatus = integration.email_service_configured ? 'Sent' : 'Blocked — SMTP Not Configured'
          const errorDetail = integration.email_service_configured
            ? null
            : 'Attempted resend, but transactional email credentials (RESEND_API_KEY / SMTP_HOST) are not configured.'

          const { data: updated, error: updateError } = await db
            .from('email_deliveries')
            .update({
              attempts: (record.attempts || 0) + 1,
              last_attempt_at: nowIso,
              status: nextStatus,
              error_details: errorDetail,
            })
            .eq('id', record.id)
            .select('*')
            .single()
          if (updateError) throw updateError

          await logAdminActivity(
            { username, action: `Retried email delivery #${record.id} (${nextStatus})`, entityType: 'delivery', entityId: record.id, ip },
            db,
          )
          return res.status(200).json(updated)
        }

        if (action === 'revoke_token' && token_id) {
          const { data: updated, error: updateError } = await db
            .from('download_tokens')
            .update({ is_revoked: true })
            .eq('id', Number(token_id))
            .select('*')
            .single()
          if (updateError || !updated) return res.status(404).json({ error: 'Download authorization not found.' })

          await logAdminActivity(
            { username, action: `Revoked download authorization #${token_id}`, entityType: 'download_token', entityId: token_id, ip },
            db,
          )
          return res.status(200).json(updated)
        }

        if (action === 'reissue_token' && token_id) {
          const newExpiry = new Date(Date.now() + 72 * 3600 * 1000).toISOString()
          const { data: updated, error: updateError } = await db
            .from('download_tokens')
            .update({
              token: generateToken(28),
              is_revoked: false,
              download_count: 0,
              expires_at: newExpiry,
            })
            .eq('id', Number(token_id))
            .select('*')
            .single()
          if (updateError || !updated) return res.status(404).json({ error: 'Download authorization not found.' })

          await logAdminActivity(
            { username, action: `Reissued download authorization #${token_id}`, entityType: 'download_token', entityId: token_id, ip },
            db,
          )
          return res.status(200).json(updated)
        }

        if (action === 'preview_order_email' && order_id) {
          const { data: order } = await db.from('orders').select('*').eq('id', Number(order_id)).maybeSingle()
          if (!order) return res.status(404).json({ error: 'Order not found.' })
          const [itemsRes, tokensRes] = await Promise.all([
            db.from('order_items').select('*').eq('order_id', order.id),
            db.from('download_tokens').select('*').eq('order_id', order.id),
          ])
          const html = buildPurchaseEmailHtml({
            order,
            items: itemsRes.data || [],
            downloadLinks: tokensRes.data || [],
          })
          return res.status(200).json({ html })
        }

        return res.status(400).json({ error: 'Unsupported delivery action.' })
      }
    }

    // -----------------------------------------------------------------------
    // 8. Page content and engineering services
    // -----------------------------------------------------------------------
    if (resource === 'content') {
      if (req.method === 'GET') {
        const [contentRes, servicesRes] = await Promise.all([
          db.from('site_content').select('*'),
          db.from('services').select('*').order('sort_order', { ascending: true }),
        ])
        const contentMap: Record<string, unknown> = {}
        for (const row of contentRes.data || []) contentMap[row.section_key] = row.content
        return res.status(200).json({ content: contentMap, services: servicesRes.data || [] })
      }

      if (req.method === 'PUT') {
        const { section_key, content, service } = req.body || {}
        const nowIso = new Date().toISOString()

        if (service && service.id) {
          const { data: updatedService, error } = await db
            .from('services')
            .update({
              name: service.name,
              tagline: service.tagline ?? '',
              description: service.description ?? '',
              deliverables: Array.isArray(service.deliverables) ? service.deliverables : [],
              turnaround: service.turnaround ?? '',
              starting_price_rwf: Number(service.starting_price_rwf) || 0,
              image_url: service.image_url ?? '',
              is_active: service.is_active !== false,
              sort_order: Number(service.sort_order) || 0,
              updated_at: nowIso,
            })
            .eq('id', Number(service.id))
            .select('*')
            .single()
          if (error) throw error

          await logAdminActivity(
            {
              username,
              action: `Updated engineering service "${updatedService.name}"`,
              entityType: 'service',
              entityId: updatedService.id,
              ip,
            },
            db,
          )
          return res.status(200).json(updatedService)
        }

        if (!section_key || !content) {
          return res.status(400).json({ error: 'section_key and content are required.' })
        }

        const { data: existing } = await db
          .from('site_content')
          .select('id')
          .eq('section_key', section_key)
          .maybeSingle()

        let saved
        if (existing) {
          const { data, error } = await db
            .from('site_content')
            .update({ content, updated_at: nowIso })
            .eq('id', existing.id)
            .select('*')
            .single()
          if (error) throw error
          saved = data
        } else {
          const { data, error } = await db
            .from('site_content')
            .insert({ section_key, content, updated_at: nowIso })
            .select('*')
            .single()
          if (error) throw error
          saved = data
        }

        await logAdminActivity(
          { username, action: `Updated site content section "${section_key}"`, entityType: 'site_content', entityId: section_key, ip },
          db,
        )
        return res.status(200).json(saved)
      }
    }

    // -----------------------------------------------------------------------
    // 9. Store settings
    // -----------------------------------------------------------------------
    if (resource === 'settings') {
      if (req.method === 'GET') {
        const { data } = await db
          .from('site_settings')
          .select('*')
          .eq('setting_key', 'general')
          .maybeSingle()
        return res.status(200).json({
          settings: data?.settings || {},
          integrations: getExternalIntegrationStatus(),
        })
      }

      if (req.method === 'PUT') {
        const { settings } = req.body || {}
        if (!settings) return res.status(400).json({ error: 'Settings payload is required.' })
        const nowIso = new Date().toISOString()

        const { data: existing } = await db
          .from('site_settings')
          .select('id')
          .eq('setting_key', 'general')
          .maybeSingle()

        let saved
        if (existing) {
          const { data, error } = await db
            .from('site_settings')
            .update({ settings, updated_at: nowIso })
            .eq('id', existing.id)
            .select('*')
            .single()
          if (error) throw error
          saved = data
        } else {
          const { data, error } = await db
            .from('site_settings')
            .insert({ setting_key: 'general', settings, updated_at: nowIso })
            .select('*')
            .single()
          if (error) throw error
          saved = data
        }

        await logAdminActivity(
          { username, action: 'Updated global store & platform settings', entityType: 'settings', entityId: 'general', ip },
          db,
        )
        return res.status(200).json({ settings: saved.settings, integrations: getExternalIntegrationStatus() })
      }
    }

    // -----------------------------------------------------------------------
    // 10. Audit log
    // -----------------------------------------------------------------------
    if (resource === 'activity') {
      const { data, error } = await db
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return res.status(200).json(data || [])
    }

    return res.status(400).json({ error: `Unknown admin resource: ${resource}` })
  } catch (error) {
    console.error('Admin manage API error:', error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Administrative request failed.' })
  }
}
