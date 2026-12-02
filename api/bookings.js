import supabase from './db-client.js';
import {
  setCors,
  generateToken,
  verifyAdminRequest,
  logAdminActivity,
  getClientIp,
  getExternalIntegrationStatus,
} from '../src/server/helpers.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    // Public booking request submission
    if (req.method === 'POST') {
      const {
        customer_name,
        customer_email,
        customer_phone,
        artist_name = '',
        service_id,
        service_name,
        preferred_date,
        preferred_time,
        project_description,
        additional_notes = '',
      } = req.body || {};

      if (
        !customer_name?.trim() ||
        !customer_email?.trim() ||
        !customer_phone?.trim() ||
        !preferred_date?.trim() ||
        !preferred_time?.trim() ||
        !project_description?.trim() ||
        (!service_id && !service_name)
      ) {
        return res.status(400).json({
          error: 'Please complete all required fields: name, email, phone, service, date, time, and project description.',
        });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(customer_email.trim())) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }

      // Check if an APPROVED booking already occupies this exact date + time slot
      const { data: conflicting } = await supabase
        .from('bookings')
        .select('id, booking_ref')
        .eq('preferred_date', preferred_date.trim())
        .eq('preferred_time', preferred_time.trim())
        .eq('status', 'Approved')
        .limit(1);

      if (conflicting && conflicting.length > 0) {
        return res.status(409).json({
          error: 'That exact date and time slot is already booked for a confirmed session. Please choose another time or date.',
        });
      }

      let resolvedServiceName = service_name || 'Studio Session';
      let resolvedServiceId = service_id ? Number(service_id) : null;
      if (resolvedServiceId) {
        const { data: svc } = await supabase
          .from('services')
          .select('id, name, is_active')
          .eq('id', resolvedServiceId)
          .maybeSingle();
        if (svc) {
          resolvedServiceName = svc.name;
        }
      }

      const bookingRef = `SKY-BK-${generateToken(3).toUpperCase()}`;
      const nowIso = new Date().toISOString();

      const { data: created, error: insertErr } = await supabase
        .from('bookings')
        .insert({
          booking_ref: bookingRef,
          customer_name: customer_name.trim(),
          customer_email: customer_email.trim().toLowerCase(),
          customer_phone: customer_phone.trim(),
          artist_name: artist_name?.trim() || '',
          service_id: resolvedServiceId,
          service_name: resolvedServiceName,
          preferred_date: preferred_date.trim(),
          preferred_time: preferred_time.trim(),
          project_description: project_description.trim(),
          additional_notes: additional_notes?.trim() || '',
          status: 'Pending',
          internal_notes: '',
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select(
          'id, booking_ref, customer_name, customer_email, customer_phone, artist_name, service_name, preferred_date, preferred_time, project_description, status, created_at'
        )
        .single();

      if (insertErr) throw insertErr;

      // Record honest notification log
      const integration = getExternalIntegrationStatus();
      await supabase.from('email_deliveries').insert({
        order_id: null,
        order_ref: bookingRef,
        recipient_email: created.customer_email,
        email_type: 'Booking Confirmation',
        subject: `A$AP Sky Studio Request Received — ${bookingRef}`,
        html_body: `<p>Hi ${created.customer_name}, your ${created.service_name} request (${bookingRef}) for ${created.preferred_date} at ${created.preferred_time} has been logged as Pending administrative review.</p>`,
        status: integration.email_service_configured ? 'Sent' : 'Blocked — SMTP Not Configured',
        attempts: 1,
        last_attempt_at: nowIso,
        error_details: integration.email_service_configured
          ? null
          : 'Transactional email credentials (RESEND_API_KEY / SMTP_HOST) are not configured in this deployment.',
        created_at: nowIso,
      });

      return res.status(201).json({
        booking: created,
        message: 'Your studio session request has been saved and is awaiting administrative confirmation.',
      });
    }

    // All GET / PUT / DELETE operations are strictly Admin-only
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error, code: auth.code });

    if (req.method === 'GET') {
      const { status, service, date, search } = req.query || {};
      let query = supabase.from('bookings').select('*').order('preferred_date', { ascending: true });
      if (status && status !== 'all') query = query.eq('status', status);
      if (service && service !== 'all') query = query.eq('service_name', service);
      if (date) query = query.eq('preferred_date', date);

      const { data, error } = await query;
      if (error) throw error;

      let rows = data || [];
      if (search?.trim()) {
        const q = search.trim().toLowerCase();
        rows = rows.filter(
          (b) =>
            b.customer_name?.toLowerCase().includes(q) ||
            b.customer_email?.toLowerCase().includes(q) ||
            b.booking_ref?.toLowerCase().includes(q) ||
            b.artist_name?.toLowerCase().includes(q)
        );
      }
      return res.status(200).json(rows);
    }

    if (req.method === 'PUT') {
      const { id, status, internal_notes, preferred_date, preferred_time } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Booking ID is required.' });

      const { data: current, error: curErr } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', Number(id))
        .maybeSingle();
      if (curErr || !current) return res.status(404).json({ error: 'Booking not found.' });

      const nextDate = preferred_date || current.preferred_date;
      const nextTime = preferred_time || current.preferred_time;
      const nextStatus = status || current.status;

      // Recheck slot availability before approving to prevent double-booking!
      if (nextStatus === 'Approved') {
        const { data: clash } = await supabase
          .from('bookings')
          .select('id, booking_ref, customer_name')
          .eq('preferred_date', nextDate)
          .eq('preferred_time', nextTime)
          .eq('status', 'Approved')
          .neq('id', current.id);

        if (clash && clash.length > 0) {
          return res.status(409).json({
            error: `Double-booking prevented: Slot ${nextDate} at ${nextTime} is already approved for ${clash[0].customer_name} (${clash[0].booking_ref}).`,
          });
        }
      }

      const updates = {
        status: nextStatus,
        preferred_date: nextDate,
        preferred_time: nextTime,
        updated_at: new Date().toISOString(),
      };
      if (typeof internal_notes === 'string') {
        updates.internal_notes = internal_notes;
      }

      const { data: updated, error: updErr } = await supabase
        .from('bookings')
        .update(updates)
        .eq('id', current.id)
        .select('*')
        .single();
      if (updErr) throw updErr;

      await logAdminActivity({
        username: auth.admin.username,
        action: `Updated booking ${current.booking_ref} (${nextStatus})`,
        entityType: 'booking',
        entityId: current.id,
        details: `${current.service_name} for ${current.customer_name} on ${nextDate} ${nextTime}`,
        ip: getClientIp(req),
      });

      return res.status(200).json(updated);
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Booking ID is required.' });
      const { error } = await supabase.from('bookings').delete().eq('id', Number(id));
      if (error) throw error;

      await logAdminActivity({
        username: auth.admin.username,
        action: 'Deleted booking record',
        entityType: 'booking',
        entityId: id,
        ip: getClientIp(req),
      });

      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Bookings API error:', err);
    return res.status(500).json({ error: err.message || 'Booking request failed.' });
  }
}
