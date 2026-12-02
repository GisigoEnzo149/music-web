import supabase from './db-client.js';
import {
  setCors,
  verifyAdminRequest,
  logAdminActivity,
  getClientIp,
  slugify,
  generateToken,
  getExternalIntegrationStatus,
  buildPurchaseEmailHtml,
} from '../src/server/helpers.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const auth = await verifyAdminRequest(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const resource = req.query?.resource || req.body?.resource;
  const ip = getClientIp(req);

  try {
    // -----------------------------------------------------------------------
    // 1. OVERVIEW ANALYTICS & METRICS
    // -----------------------------------------------------------------------
    if (resource === 'overview') {
      const days = Number(req.query?.days || 30);
      const sinceDate = new Date(Date.now() - days * 86400 * 1000).toISOString();

      const [
        beatsRes,
        kitsRes,
        ordersRes,
        paymentsRes,
        bookingsRes,
        deliveriesRes,
        logsRes,
      ] = await Promise.all([
        supabase.from('beats').select('id, title, genre, starting_price_rwf, status, artwork_url, created_at'),
        supabase.from('sound_kits').select('id, title, category_name, price_rwf, status, artwork_url, created_at'),
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('payments').select('*').order('created_at', { ascending: false }),
        supabase.from('bookings').select('*').order('created_at', { ascending: false }),
        supabase.from('email_deliveries').select('*').order('created_at', { ascending: false }),
        supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(15),
      ]);

      const beats = beatsRes.data || [];
      const kits = kitsRes.data || [];
      const orders = ordersRes.data || [];
      const payments = paymentsRes.data || [];
      const bookings = bookingsRes.data || [];
      const deliveries = deliveriesRes.data || [];

      const verifiedPayments = payments.filter((p) => p.status === 'Successful');
      const pendingPayments = payments.filter((p) => p.status === 'Pending');
      const verifiedRevenueRwf = verifiedPayments.reduce((s, p) => s + Number(p.amount_rwf || 0), 0);
      const pendingAmountRwf = pendingPayments.reduce((s, p) => s + Number(p.amount_rwf || 0), 0);

      // Build daily time-series within window
      const dayBuckets = {};
      for (let i = Math.min(days, 14) - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400 * 1000).toISOString().slice(0, 10);
        dayBuckets[d] = { date: d, verified_revenue: 0, orders: 0, bookings: 0 };
      }

      for (const o of orders) {
        const d = (o.created_at || '').slice(0, 10);
        if (dayBuckets[d]) dayBuckets[d].orders += 1;
      }
      for (const p of verifiedPayments) {
        const d = (p.verified_at || p.created_at || '').slice(0, 10);
        if (dayBuckets[d]) dayBuckets[d].verified_revenue += Number(p.amount_rwf || 0);
      }
      for (const b of bookings) {
        const d = (b.created_at || '').slice(0, 10);
        if (dayBuckets[d]) dayBuckets[d].bookings += 1;
      }

      const filteredOrdersCount = orders.filter((o) => o.created_at >= sinceDate).length;

      return res.status(200).json({
        stats: {
          total_beats: beats.length,
          published_beats: beats.filter((b) => b.status === 'published').length,
          draft_beats: beats.filter((b) => b.status === 'draft').length,
          total_kits: kits.length,
          published_kits: kits.filter((k) => k.status === 'published').length,
          total_orders: orders.length,
          window_orders: filteredOrdersCount,
          successful_payments: verifiedPayments.length,
          verified_revenue_rwf: verifiedRevenueRwf,
          pending_payments: pendingPayments.length,
          pending_amount_rwf: pendingAmountRwf,
          pending_bookings: bookings.filter((b) => b.status === 'Pending').length,
          failed_deliveries: deliveries.filter(
            (d) => d.status === 'Failed' || d.status.startsWith('Blocked')
          ).length,
        },
        series: Object.values(dayBuckets),
        recent_orders: orders.slice(0, 6),
        recent_bookings: bookings.slice(0, 6),
        recent_products: [
          ...beats.map((b) => ({ ...b, product_type: 'Beat', price_rwf: b.starting_price_rwf })),
          ...kits.map((k) => ({ ...k, product_type: 'Sound Kit' })),
        ]
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .slice(0, 6),
        recent_activity: logsRes.data || [],
        integrations: getExternalIntegrationStatus(),
      });
    }

    // -----------------------------------------------------------------------
    // 2. BEATS MANAGEMENT + PER-BEAT LICENSES
    // -----------------------------------------------------------------------
    if (resource === 'beats') {
      if (req.method === 'GET') {
        const { id } = req.query || {};
        if (id) {
          const { data: beat, error } = await supabase
            .from('beats')
            .select('*')
            .eq('id', Number(id))
            .maybeSingle();
          if (error || !beat) return res.status(404).json({ error: 'Beat not found.' });
          const { data: licenses } = await supabase
            .from('beat_licenses')
            .select('*')
            .eq('beat_id', beat.id)
            .order('sort_order', { ascending: true });
          return res.status(200).json({ ...beat, licenses: licenses || [] });
        }

        const [beatsRes, licRes] = await Promise.all([
          supabase.from('beats').select('*').order('created_at', { ascending: false }),
          supabase.from('beat_licenses').select('*').order('sort_order', { ascending: true }),
        ]);
        if (beatsRes.error) throw beatsRes.error;
        const allLic = licRes.data || [];
        const list = (beatsRes.data || []).map((b) => ({
          ...b,
          licenses: allLic.filter((l) => l.beat_id === b.id),
        }));
        return res.status(200).json(list);
      }

      if (req.method === 'POST') {
        const { action, beat_id, beat = {}, licenses = [] } = req.body || {};

        if (action === 'duplicate' && beat_id) {
          const { data: orig } = await supabase.from('beats').select('*').eq('id', Number(beat_id)).single();
          const { data: origLics } = await supabase.from('beat_licenses').select('*').eq('beat_id', orig.id);

          const copySlug = `${orig.slug}-copy-${Date.now().toString(36)}`;
          const nowIso = new Date().toISOString();
          const { id: _ignore, ...rest } = orig;
          const { data: cloned, error: cloneErr } = await supabase
            .from('beats')
            .insert({
              ...rest,
              title: `${orig.title} (Copy)`,
              slug: copySlug,
              status: 'draft',
              is_exclusive_sold: false,
              play_count: 0,
              created_at: nowIso,
              updated_at: nowIso,
            })
            .select('*')
            .single();
          if (cloneErr) throw cloneErr;

          if (origLics && origLics.length > 0) {
            await supabase.from('beat_licenses').insert(
              origLics.map(({ id: _lid, ...l }) => ({
                ...l,
                beat_id: cloned.id,
                is_sold: false,
                created_at: nowIso,
              }))
            );
          }

          await logAdminActivity({
            username: auth.admin.username,
            action: `Duplicated beat "${orig.title}"`,
            entityType: 'beat',
            entityId: cloned.id,
            ip,
          });
          return res.status(201).json(cloned);
        }

        if (!beat.title?.trim() || !beat.genre?.trim() || !beat.bpm || !beat.musical_key?.trim()) {
          return res.status(400).json({ error: 'Beat title, genre, BPM, and musical key are required.' });
        }

        const enabledPrices = (licenses || [])
          .filter((l) => l.is_enabled !== false)
          .map((l) => Number(l.price_rwf) || 0)
          .filter((p) => p > 0);
        const startingPrice = enabledPrices.length > 0 ? Math.min(...enabledPrices) : Number(beat.starting_price_rwf) || 25000;

        let slug = slugify(beat.slug || beat.title);
        const { data: slugTaken } = await supabase.from('beats').select('id').eq('slug', slug).maybeSingle();
        if (slugTaken) slug = `${slug}-${Date.now().toString(36)}`;

        const nowIso = new Date().toISOString();
        const { data: created, error: createErr } = await supabase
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
          .single();

        if (createErr) throw createErr;

        if (Array.isArray(licenses) && licenses.length > 0) {
          const licRows = licenses.map((l, idx) => ({
            beat_id: created.id,
            name: l.name || 'Standard License',
            tier_type: l.tier_type || 'Basic',
            price_rwf: Number(l.price_rwf) || 25000,
            description: l.description || '',
            usage_permissions: l.usage_permissions || '',
            commercial_permissions: l.commercial_permissions || '',
            streaming_limit: l.streaming_limit || '',
            distribution_limit: l.distribution_limit || '',
            monetization_allowed: l.monetization_allowed !== false,
            credit_requirement: l.credit_requirement || 'Prod. by A$AP Sky',
            is_exclusive: Boolean(l.is_exclusive || l.tier_type === 'Exclusive'),
            delivery_formats: l.delivery_formats || 'MP3 + WAV',
            delivery_file_keys: Array.isArray(l.delivery_file_keys) ? l.delivery_file_keys : [],
            full_terms: l.full_terms || '',
            is_enabled: l.is_enabled !== false,
            is_sold: false,
            sort_order: idx,
            created_at: nowIso,
          }));
          await supabase.from('beat_licenses').insert(licRows);
        }

        await logAdminActivity({
          username: auth.admin.username,
          action: `${created.status === 'published' ? 'Published' : 'Saved draft'} beat "${created.title}"`,
          entityType: 'beat',
          entityId: created.id,
          ip,
        });

        return res.status(201).json(created);
      }

      if (req.method === 'PUT') {
        const { id, beat = {}, licenses, quick_status } = req.body || {};
        if (!id) return res.status(400).json({ error: 'Beat ID is required.' });

        const nowIso = new Date().toISOString();

        if (quick_status) {
          const { data: updated, error } = await supabase
            .from('beats')
            .update({ status: quick_status, updated_at: nowIso })
            .eq('id', Number(id))
            .select('*')
            .single();
          if (error) throw error;

          await logAdminActivity({
            username: auth.admin.username,
            action: `Changed beat "${updated.title}" status to ${quick_status}`,
            entityType: 'beat',
            entityId: updated.id,
            ip,
          });
          return res.status(200).json(updated);
        }

        let startingPrice = Number(beat.starting_price_rwf) || 25000;
        if (Array.isArray(licenses) && licenses.length > 0) {
          const enabledPrices = licenses
            .filter((l) => l.is_enabled !== false && !l.is_sold)
            .map((l) => Number(l.price_rwf) || 0)
            .filter((p) => p > 0);
          if (enabledPrices.length > 0) startingPrice = Math.min(...enabledPrices);
        }

        const updates = {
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
        };

        const { data: updated, error: updErr } = await supabase
          .from('beats')
          .update(updates)
          .eq('id', Number(id))
          .select('*')
          .single();
        if (updErr) throw updErr;

        // Replace beat_licenses cleanly while preserving historical order_items snapshots untouched
        if (Array.isArray(licenses)) {
          await supabase.from('beat_licenses').delete().eq('beat_id', updated.id);
          if (licenses.length > 0) {
            await supabase.from('beat_licenses').insert(
              licenses.map((l, idx) => ({
                beat_id: updated.id,
                name: l.name || 'License',
                tier_type: l.tier_type || 'Basic',
                price_rwf: Number(l.price_rwf) || 25000,
                description: l.description || '',
                usage_permissions: l.usage_permissions || '',
                commercial_permissions: l.commercial_permissions || '',
                streaming_limit: l.streaming_limit || '',
                distribution_limit: l.distribution_limit || '',
                monetization_allowed: l.monetization_allowed !== false,
                credit_requirement: l.credit_requirement || 'Prod. by A$AP Sky',
                is_exclusive: Boolean(l.is_exclusive || l.tier_type === 'Exclusive'),
                delivery_formats: l.delivery_formats || 'MP3 + WAV',
                delivery_file_keys: Array.isArray(l.delivery_file_keys) ? l.delivery_file_keys : [],
                full_terms: l.full_terms || '',
                is_enabled: l.is_enabled !== false,
                is_sold: Boolean(l.is_sold),
                sort_order: idx,
                created_at: nowIso,
              }))
            );
          }
        }

        await logAdminActivity({
          username: auth.admin.username,
          action: `Updated beat "${updated.title}" (${updated.status})`,
          entityType: 'beat',
          entityId: updated.id,
          ip,
        });

        return res.status(200).json(updated);
      }

      if (req.method === 'DELETE') {
        const { id } = req.body || {};
        if (!id) return res.status(400).json({ error: 'Beat ID is required.' });

        // Check if beat has historical orders — if so, archive instead of hard delete
        const { data: hasOrders } = await supabase
          .from('order_items')
          .select('id')
          .eq('item_type', 'beat')
          .eq('product_id', Number(id))
          .limit(1);

        if (hasOrders && hasOrders.length > 0) {
          await supabase
            .from('beats')
            .update({ status: 'archived', is_available: false, updated_at: new Date().toISOString() })
            .eq('id', Number(id));
          return res.status(200).json({
            ok: true,
            archived: true,
            message: 'Beat has historical customer purchases and was safely archived instead of deleted.',
          });
        }

        await supabase.from('beats').delete().eq('id', Number(id));
        await logAdminActivity({
          username: auth.admin.username,
          action: `Deleted beat #${id}`,
          entityType: 'beat',
          entityId: id,
          ip,
        });
        return res.status(200).json({ ok: true });
      }
    }

    // -----------------------------------------------------------------------
    // 3. SOUND KITS MANAGEMENT
    // -----------------------------------------------------------------------
    if (resource === 'kits') {
      if (req.method === 'GET') {
        const { id } = req.query || {};
        if (id) {
          const { data: kit, error } = await supabase
            .from('sound_kits')
            .select('*')
            .eq('id', Number(id))
            .maybeSingle();
          if (error || !kit) return res.status(404).json({ error: 'Sound kit not found.' });
          return res.status(200).json(kit);
        }
        const { data, error } = await supabase
          .from('sound_kits')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) throw error;
        return res.status(200).json(data || []);
      }

      if (req.method === 'POST') {
        const { action, kit_id, kit = {} } = req.body || {};

        if (action === 'duplicate' && kit_id) {
          const { data: orig } = await supabase.from('sound_kits').select('*').eq('id', Number(kit_id)).single();
          const { id: _id, ...rest } = orig;
          const nowIso = new Date().toISOString();
          const { data: cloned, error } = await supabase
            .from('sound_kits')
            .insert({
              ...rest,
              title: `${orig.title} (Copy)`,
              slug: `${orig.slug}-copy-${Date.now().toString(36)}`,
              status: 'draft',
              created_at: nowIso,
              updated_at: nowIso,
            })
            .select('*')
            .single();
          if (error) throw error;
          await logAdminActivity({
            username: auth.admin.username,
            action: `Duplicated sound kit "${orig.title}"`,
            entityType: 'kit',
            entityId: cloned.id,
            ip,
          });
          return res.status(201).json(cloned);
        }

        if (!kit.title?.trim() || !kit.category_name?.trim() || kit.price_rwf === undefined) {
          return res.status(400).json({ error: 'Kit name, category, and RWF price are required.' });
        }

        let slug = slugify(kit.slug || kit.title);
        const { data: slugTaken } = await supabase.from('sound_kits').select('id').eq('slug', slug).maybeSingle();
        if (slugTaken) slug = `${slug}-${Date.now().toString(36)}`;

        const nowIso = new Date().toISOString();
        const { data: created, error } = await supabase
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
          .single();

        if (error) throw error;

        await logAdminActivity({
          username: auth.admin.username,
          action: `${created.status === 'published' ? 'Published' : 'Saved draft'} kit "${created.title}"`,
          entityType: 'kit',
          entityId: created.id,
          ip,
        });
        return res.status(201).json(created);
      }

      if (req.method === 'PUT') {
        const { id, kit = {}, quick_status } = req.body || {};
        if (!id) return res.status(400).json({ error: 'Kit ID is required.' });
        const nowIso = new Date().toISOString();

        if (quick_status) {
          const { data: updated, error } = await supabase
            .from('sound_kits')
            .update({ status: quick_status, updated_at: nowIso })
            .eq('id', Number(id))
            .select('*')
            .single();
          if (error) throw error;
          await logAdminActivity({
            username: auth.admin.username,
            action: `Changed kit "${updated.title}" status to ${quick_status}`,
            entityType: 'kit',
            entityId: updated.id,
            ip,
          });
          return res.status(200).json(updated);
        }

        const { data: updated, error } = await supabase
          .from('sound_kits')
          .update({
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
          })
          .eq('id', Number(id))
          .select('*')
          .single();
        if (error) throw error;

        await logAdminActivity({
          username: auth.admin.username,
          action: `Updated sound kit "${updated.title}" (${updated.status})`,
          entityType: 'kit',
          entityId: updated.id,
          ip,
        });
        return res.status(200).json(updated);
      }

      if (req.method === 'DELETE') {
        const { id } = req.body || {};
        if (!id) return res.status(400).json({ error: 'Kit ID is required.' });

        const { data: hasOrders } = await supabase
          .from('order_items')
          .select('id')
          .eq('item_type', 'kit')
          .eq('product_id', Number(id))
          .limit(1);

        if (hasOrders && hasOrders.length > 0) {
          await supabase
            .from('sound_kits')
            .update({ status: 'archived', is_available: false, updated_at: new Date().toISOString() })
            .eq('id', Number(id));
          return res.status(200).json({
            ok: true,
            archived: true,
            message: 'Sound kit has historical customer orders and was safely archived instead of deleted.',
          });
        }

        await supabase.from('sound_kits').delete().eq('id', Number(id));
        await logAdminActivity({
          username: auth.admin.username,
          action: `Deleted sound kit #${id}`,
          entityType: 'kit',
          entityId: id,
          ip,
        });
        return res.status(200).json({ ok: true });
      }
    }

    // -----------------------------------------------------------------------
    // 4. CATEGORIES MANAGEMENT
    // -----------------------------------------------------------------------
    if (resource === 'categories') {
      if (req.method === 'GET') {
        const { data, error } = await supabase
          .from('categories')
          .select('*')
          .order('sort_order', { ascending: true });
        if (error) throw error;
        return res.status(200).json(data || []);
      }

      if (req.method === 'POST') {
        const { name, type = 'kit', description = '', sort_order = 0 } = req.body || {};
        if (!name?.trim()) return res.status(400).json({ error: 'Category name is required.' });
        const { data, error } = await supabase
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
          .single();
        if (error) throw error;
        await logAdminActivity({
          username: auth.admin.username,
          action: `Created category "${data.name}"`,
          entityType: 'category',
          entityId: data.id,
          ip,
        });
        return res.status(201).json(data);
      }

      if (req.method === 'PUT') {
        const { id, name, description, sort_order, is_active } = req.body || {};
        if (!id) return res.status(400).json({ error: 'Category ID is required.' });
        const updates = {};
        if (name !== undefined) {
          updates.name = name.trim();
          updates.slug = slugify(name);
        }
        if (description !== undefined) updates.description = description;
        if (sort_order !== undefined) updates.sort_order = Number(sort_order);
        if (is_active !== undefined) updates.is_active = Boolean(is_active);

        const { data, error } = await supabase
          .from('categories')
          .update(updates)
          .eq('id', Number(id))
          .select('*')
          .single();
        if (error) throw error;
        await logAdminActivity({
          username: auth.admin.username,
          action: `Updated category "${data.name}"`,
          entityType: 'category',
          entityId: data.id,
          ip,
        });
        return res.status(200).json(data);
      }
    }

    // -----------------------------------------------------------------------
    // 5. REUSABLE LICENSE TEMPLATES
    // -----------------------------------------------------------------------
    if (resource === 'license_templates') {
      if (req.method === 'GET') {
        const { data, error } = await supabase
          .from('license_templates')
          .select('*')
          .order('sort_order', { ascending: true });
        if (error) throw error;
        return res.status(200).json(data || []);
      }

      if (req.method === 'POST') {
        const tpl = req.body?.template || req.body || {};
        if (!tpl.name?.trim() || !tpl.default_price_rwf) {
          return res.status(400).json({ error: 'Template name and default RWF price are required.' });
        }
        const { data, error } = await supabase
          .from('license_templates')
          .insert({
            name: tpl.name.trim(),
            tier_type: tpl.tier_type || 'Basic',
            default_price_rwf: Number(tpl.default_price_rwf),
            description: tpl.description || '',
            usage_permissions: tpl.usage_permissions || '',
            commercial_permissions: tpl.commercial_permissions || '',
            streaming_limit: tpl.streaming_limit || '',
            distribution_limit: tpl.distribution_limit || '',
            monetization_allowed: tpl.monetization_allowed !== false,
            credit_requirement: tpl.credit_requirement || 'Prod. by A$AP Sky',
            is_exclusive: Boolean(tpl.is_exclusive || tpl.tier_type === 'Exclusive'),
            delivery_formats: tpl.delivery_formats || 'MP3 + WAV',
            full_terms: tpl.full_terms || '',
            is_active: tpl.is_active !== false,
            sort_order: Number(tpl.sort_order) || 0,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();
        if (error) throw error;
        await logAdminActivity({
          username: auth.admin.username,
          action: `Created license template "${data.name}"`,
          entityType: 'license_template',
          entityId: data.id,
          ip,
        });
        return res.status(201).json(data);
      }

      if (req.method === 'PUT') {
        const { id, template = {} } = req.body || {};
        if (!id) return res.status(400).json({ error: 'Template ID is required.' });
        const { data, error } = await supabase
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
          .single();
        if (error) throw error;
        await logAdminActivity({
          username: auth.admin.username,
          action: `Updated license template "${data.name}"`,
          entityType: 'license_template',
          entityId: data.id,
          ip,
        });
        return res.status(200).json(data);
      }

      if (req.method === 'DELETE') {
        const { id } = req.body || {};
        await supabase.from('license_templates').delete().eq('id', Number(id));
        await logAdminActivity({
          username: auth.admin.username,
          action: `Deleted license template #${id}`,
          entityType: 'license_template',
          entityId: id,
          ip,
        });
        return res.status(200).json({ ok: true });
      }
    }

    // -----------------------------------------------------------------------
    // 6. ORDERS, PAYMENTS & DERIVED CUSTOMERS
    // -----------------------------------------------------------------------
    if (resource === 'orders') {
      const [ordersRes, itemsRes, tokensRes] = await Promise.all([
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('order_items').select('*'),
        supabase.from('download_tokens').select('*'),
      ]);
      if (ordersRes.error) throw ordersRes.error;
      const items = itemsRes.data || [];
      const tokens = tokensRes.data || [];
      const enriched = (ordersRes.data || []).map((o) => ({
        ...o,
        items: items.filter((i) => i.order_id === o.id),
        download_tokens: tokens.filter((t) => t.order_id === o.id),
      }));
      return res.status(200).json(enriched);
    }

    if (resource === 'payments') {
      const { data, error } = await supabase
        .from('payments')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    if (resource === 'customers') {
      const [ordersRes, bookingsRes] = await Promise.all([
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('bookings').select('*').order('created_at', { ascending: false }),
      ]);
      const customerMap = new Map();

      for (const o of ordersRes.data || []) {
        const key = (o.customer_email || '').toLowerCase();
        if (!key) continue;
        const entry = customerMap.get(key) || {
          email: key,
          name: o.customer_name,
          phone: o.customer_phone || '',
          country: o.customer_country || 'Rwanda',
          orders: [],
          bookings: [],
          verified_spend_rwf: 0,
          last_activity_at: o.created_at,
        };
        entry.orders.push(o);
        if (o.payment_status === 'Successful') {
          entry.verified_spend_rwf += Number(o.total_rwf || 0);
        }
        if (new Date(o.created_at) > new Date(entry.last_activity_at)) {
          entry.last_activity_at = o.created_at;
        }
        customerMap.set(key, entry);
      }

      for (const b of bookingsRes.data || []) {
        const key = (b.customer_email || '').toLowerCase();
        if (!key) continue;
        const entry = customerMap.get(key) || {
          email: key,
          name: b.customer_name,
          phone: b.customer_phone || '',
          country: 'Rwanda',
          orders: [],
          bookings: [],
          verified_spend_rwf: 0,
          last_activity_at: b.created_at,
        };
        if (!entry.phone && b.customer_phone) entry.phone = b.customer_phone;
        entry.bookings.push(b);
        if (new Date(b.created_at) > new Date(entry.last_activity_at)) {
          entry.last_activity_at = b.created_at;
        }
        customerMap.set(key, entry);
      }

      const list = Array.from(customerMap.values()).sort(
        (a, b) => new Date(b.last_activity_at) - new Date(a.last_activity_at)
      );
      return res.status(200).json(list);
    }

    // -----------------------------------------------------------------------
    // 7. EMAIL & DIGITAL DELIVERY ADMINISTRATION
    // -----------------------------------------------------------------------
    if (resource === 'deliveries') {
      if (req.method === 'GET') {
        const [emailsRes, tokensRes] = await Promise.all([
          supabase.from('email_deliveries').select('*').order('created_at', { ascending: false }),
          supabase.from('download_tokens').select('*').order('created_at', { ascending: false }),
        ]);
        return res.status(200).json({
          emails: emailsRes.data || [],
          tokens: tokensRes.data || [],
          integrations: getExternalIntegrationStatus(),
        });
      }

      if (req.method === 'POST') {
        const { action, email_id, token_id, order_id } = req.body || {};
        const nowIso = new Date().toISOString();
        const integration = getExternalIntegrationStatus();

        if (action === 'resend_email' && email_id) {
          const { data: rec } = await supabase
            .from('email_deliveries')
            .select('*')
            .eq('id', Number(email_id))
            .single();

          const nextStatus = integration.email_service_configured ? 'Sent' : 'Blocked — SMTP Not Configured';
          const errDetail = integration.email_service_configured
            ? null
            : 'Attempted resend, but transactional email credentials (RESEND_API_KEY / SMTP_HOST) are not configured.';

          const { data: updated } = await supabase
            .from('email_deliveries')
            .update({
              attempts: (rec.attempts || 0) + 1,
              last_attempt_at: nowIso,
              status: nextStatus,
              error_details: errDetail,
            })
            .eq('id', rec.id)
            .select('*')
            .single();

          await logAdminActivity({
            username: auth.admin.username,
            action: `Retried email delivery #${rec.id} (${nextStatus})`,
            entityType: 'delivery',
            entityId: rec.id,
            ip,
          });
          return res.status(200).json(updated);
        }

        if (action === 'revoke_token' && token_id) {
          const { data: updated } = await supabase
            .from('download_tokens')
            .update({ is_revoked: true })
            .eq('id', Number(token_id))
            .select('*')
            .single();
          await logAdminActivity({
            username: auth.admin.username,
            action: `Revoked download authorization #${token_id}`,
            entityType: 'download_token',
            entityId: token_id,
            ip,
          });
          return res.status(200).json(updated);
        }

        if (action === 'reissue_token' && token_id) {
          const newExpiry = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
          const { data: updated } = await supabase
            .from('download_tokens')
            .update({
              token: generateToken(28),
              is_revoked: false,
              download_count: 0,
              expires_at: newExpiry,
            })
            .eq('id', Number(token_id))
            .select('*')
            .single();
          await logAdminActivity({
            username: auth.admin.username,
            action: `Reissued download authorization #${token_id}`,
            entityType: 'download_token',
            entityId: token_id,
            ip,
          });
          return res.status(200).json(updated);
        }

        if (action === 'preview_order_email' && order_id) {
          const { data: order } = await supabase.from('orders').select('*').eq('id', Number(order_id)).single();
          const { data: items } = await supabase.from('order_items').select('*').eq('order_id', order.id);
          const { data: tokens } = await supabase.from('download_tokens').select('*').eq('order_id', order.id);
          const html = buildPurchaseEmailHtml({
            order,
            items: items || [],
            downloadLinks: tokens || [],
          });
          return res.status(200).json({ html });
        }
      }
    }

    // -----------------------------------------------------------------------
    // 8. SITE CONTENT & SERVICES MANAGEMENT
    // -----------------------------------------------------------------------
    if (resource === 'content') {
      if (req.method === 'GET') {
        const [contentRes, servicesRes] = await Promise.all([
          supabase.from('site_content').select('*'),
          supabase.from('services').select('*').order('sort_order', { ascending: true }),
        ]);
        const contentMap = {};
        for (const row of contentRes.data || []) {
          contentMap[row.section_key] = row.content;
        }
        return res.status(200).json({ content: contentMap, services: servicesRes.data || [] });
      }

      if (req.method === 'PUT') {
        const { section_key, content, service } = req.body || {};
        const nowIso = new Date().toISOString();

        if (service && service.id) {
          const { data: updatedSvc, error } = await supabase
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
            .single();
          if (error) throw error;

          await logAdminActivity({
            username: auth.admin.username,
            action: `Updated engineering service "${updatedSvc.name}"`,
            entityType: 'service',
            entityId: updatedSvc.id,
            ip,
          });
          return res.status(200).json(updatedSvc);
        }

        if (!section_key || !content) {
          return res.status(400).json({ error: 'section_key and content are required.' });
        }

        const { data: existing } = await supabase
          .from('site_content')
          .select('id')
          .eq('section_key', section_key)
          .maybeSingle();

        let saved;
        if (existing) {
          const { data, error } = await supabase
            .from('site_content')
            .update({ content, updated_at: nowIso })
            .eq('id', existing.id)
            .select('*')
            .single();
          if (error) throw error;
          saved = data;
        } else {
          const { data, error } = await supabase
            .from('site_content')
            .insert({ section_key, content, updated_at: nowIso })
            .select('*')
            .single();
          if (error) throw error;
          saved = data;
        }

        await logAdminActivity({
          username: auth.admin.username,
          action: `Updated site content section "${section_key}"`,
          entityType: 'site_content',
          entityId: section_key,
          ip,
        });
        return res.status(200).json(saved);
      }
    }

    // -----------------------------------------------------------------------
    // 9. SITE SETTINGS
    // -----------------------------------------------------------------------
    if (resource === 'settings') {
      if (req.method === 'GET') {
        const { data } = await supabase
          .from('site_settings')
          .select('*')
          .eq('setting_key', 'general')
          .maybeSingle();
        return res.status(200).json({
          settings: data?.settings || {},
          integrations: getExternalIntegrationStatus(),
        });
      }

      if (req.method === 'PUT') {
        const { settings } = req.body || {};
        if (!settings) return res.status(400).json({ error: 'Settings payload is required.' });
        const nowIso = new Date().toISOString();

        const { data: existing } = await supabase
          .from('site_settings')
          .select('id')
          .eq('setting_key', 'general')
          .maybeSingle();

        let saved;
        if (existing) {
          const { data, error } = await supabase
            .from('site_settings')
            .update({ settings, updated_at: nowIso })
            .eq('id', existing.id)
            .select('*')
            .single();
          if (error) throw error;
          saved = data;
        } else {
          const { data, error } = await supabase
            .from('site_settings')
            .insert({ setting_key: 'general', settings, updated_at: nowIso })
            .select('*')
            .single();
          if (error) throw error;
          saved = data;
        }

        await logAdminActivity({
          username: auth.admin.username,
          action: 'Updated global store & platform settings',
          entityType: 'settings',
          entityId: 'general',
          ip,
        });
        return res.status(200).json({ settings: saved.settings, integrations: getExternalIntegrationStatus() });
      }
    }

    // -----------------------------------------------------------------------
    // 10. AUDIT ACTIVITY LOGS
    // -----------------------------------------------------------------------
    if (resource === 'activity') {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    return res.status(400).json({ error: `Unknown admin resource: ${resource}` });
  } catch (err) {
    console.error('Admin manage API error:', err);
    return res.status(500).json({ error: err.message || 'Administrative request failed.' });
  }
}
