import { db, withTransaction } from '../lib/client.js'
import { DbError } from '../lib/query.js'
import type { ApiRequest, ApiResponse } from './context.js'
import { generateToken, getClientIp, getExternalIntegrationStatus, logAdminActivity, setCors, verifyAdminRequest } from './helpers.js'
import { isDate, isEmail, isText } from './validation.js'

/**
 * Studio session requests.
 *
 *   POST   (public)  submit a booking request
 *   GET    (admin)   list bookings, filtered by status, service, date or search
 *   PUT    (admin)   change status, date, time or internal notes
 *   DELETE (admin)   remove a booking
 *
 * A request is only a request: it stays Pending until an administrator
 * approves it, and two approved sessions can never share a date and time.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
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
      } = req.body || {}

      if (
        !isText(customer_name, 120) ||
        !isText(customer_email, 254) ||
        !isText(customer_phone, 40) ||
        !isText(preferred_date, 10) ||
        !isText(preferred_time, 20) ||
        !isText(project_description, 4000) ||
        (!service_id && !isText(service_name, 120))
      ) {
        return res.status(400).json({
          error: 'Please complete all required fields: name, email, phone, service, date, time, and project description.',
        })
      }

      if (!isEmail(customer_email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' })
      }
      if (!isDate(preferred_date)) {
        return res.status(400).json({ error: 'Please choose a valid date.' })
      }

      const result = await withTransaction(async (txDb) => {
        // A slot that already has a confirmed session cannot be requested again.
        const { data: conflicting } = await txDb
          .from('bookings')
          .select('id, booking_ref')
          .eq('preferred_date', preferred_date.trim())
          .eq('preferred_time', preferred_time.trim())
          .eq('status', 'Approved')
          .limit(1)

        if (conflicting && conflicting.length > 0) {
          return {
            status: 409,
            body: {
              error: 'That exact date and time slot is already booked for a confirmed session. Please choose another time or date.',
            },
          }
        }

        let resolvedServiceName = isText(service_name, 120) ? service_name.trim() : 'Studio Session'
        const resolvedServiceId = service_id ? Number(service_id) : null
        if (resolvedServiceId) {
          const { data: service } = await txDb
            .from('services')
            .select('id, name, is_active')
            .eq('id', resolvedServiceId)
            .maybeSingle()
          if (service) resolvedServiceName = service.name
        }

        const bookingRef = `SKY-BK-${generateToken(3).toUpperCase()}`
        const nowIso = new Date().toISOString()

        const { data: created, error: insertError } = await txDb
          .from('bookings')
          .insert({
            booking_ref: bookingRef,
            customer_name: customer_name.trim(),
            customer_email: customer_email.trim().toLowerCase(),
            customer_phone: customer_phone.trim(),
            artist_name: typeof artist_name === 'string' ? artist_name.trim().slice(0, 120) : '',
            service_id: resolvedServiceId,
            service_name: resolvedServiceName,
            preferred_date: preferred_date.trim(),
            preferred_time: preferred_time.trim(),
            project_description: project_description.trim(),
            additional_notes: typeof additional_notes === 'string' ? additional_notes.trim().slice(0, 2000) : '',
            status: 'Pending',
            internal_notes: '',
            created_at: nowIso,
            updated_at: nowIso,
          })
          .select(
            'id, booking_ref, customer_name, customer_email, customer_phone, artist_name, service_name, preferred_date, preferred_time, project_description, status, created_at',
          )
          .single()

        if (insertError) throw insertError

        // A record of the confirmation message, whether or not e-mail can be sent.
        const integration = getExternalIntegrationStatus()
        await txDb.from('email_deliveries').insert({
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
        })

        return {
          status: 201,
          body: {
            booking: created,
            message: 'Your studio session request has been saved and is awaiting administrative confirmation.',
          },
        }
      })

      return res.status(result.status).json(result.body)
    }

    // Everything below is for administrators only.
    const auth = await verifyAdminRequest(req)
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error, code: auth.code })

    if (req.method === 'GET') {
      const { status, service, date, search } = req.query || {}
      let query = db.from('bookings').select('*').order('preferred_date', { ascending: true })
      if (status && status !== 'all') query = query.eq('status', status)
      if (service && service !== 'all') query = query.eq('service_name', service)
      if (date) query = query.eq('preferred_date', date)

      const { data, error } = await query
      if (error) throw error

      let rows = data || []
      if (typeof search === 'string' && search.trim()) {
        const needle = search.trim().toLowerCase()
        rows = rows.filter(
          (booking) =>
            booking.customer_name?.toLowerCase().includes(needle) ||
            booking.customer_email?.toLowerCase().includes(needle) ||
            booking.booking_ref?.toLowerCase().includes(needle) ||
            booking.artist_name?.toLowerCase().includes(needle),
        )
      }
      return res.status(200).json(rows)
    }

    if (req.method === 'PUT') {
      const { id, status, internal_notes, preferred_date, preferred_time } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Booking ID is required.' })

      const result = await withTransaction(async (txDb) => {
        const { data: current, error: currentError } = await txDb
          .from('bookings')
          .select('*')
          .eq('id', Number(id))
          .maybeSingle()
        if (currentError || !current) return { status: 404, body: { error: 'Booking not found.' } }

        const nextDate = preferred_date || current.preferred_date
        const nextTime = preferred_time || current.preferred_time
        const nextStatus = status || current.status

        // Checked again on approval, in case another session took the slot meanwhile.
        if (nextStatus === 'Approved') {
          const { data: clash } = await txDb
            .from('bookings')
            .select('id, booking_ref, customer_name')
            .eq('preferred_date', nextDate)
            .eq('preferred_time', nextTime)
            .eq('status', 'Approved')
            .neq('id', current.id)

          if (clash && clash.length > 0) {
            return {
              status: 409,
              body: {
                error: `Double-booking prevented: Slot ${nextDate} at ${nextTime} is already approved for ${clash[0].customer_name} (${clash[0].booking_ref}).`,
              },
            }
          }
        }

        const updates: Record<string, unknown> = {
          status: nextStatus,
          preferred_date: nextDate,
          preferred_time: nextTime,
          updated_at: new Date().toISOString(),
        }
        if (typeof internal_notes === 'string') updates.internal_notes = internal_notes.slice(0, 4000)

        const { data: updated, error: updateError } = await txDb
          .from('bookings')
          .update(updates)
          .eq('id', current.id)
          .select('*')
          .single()
        if (updateError) throw updateError

        await logAdminActivity({
          username: auth.admin.username,
          action: `Updated booking ${current.booking_ref} (${nextStatus})`,
          entityType: 'booking',
          entityId: current.id,
          details: `${current.service_name} for ${current.customer_name} on ${nextDate} ${nextTime}`,
          ip: getClientIp(req),
        }, txDb)

        return { status: 200, body: updated }
      })

      return res.status(result.status).json(result.body)
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Booking ID is required.' })
      const { error } = await db.from('bookings').delete().eq('id', Number(id))
      if (error) throw error

      await logAdminActivity({
        username: auth.admin.username,
        action: 'Deleted booking record',
        entityType: 'booking',
        entityId: id,
        ip: getClientIp(req),
      })

      return res.status(200).json({ ok: true })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (error) {
    // The database also refuses two approved sessions in one slot; report it the same way.
    if (error instanceof DbError && error.code === '23505') {
      return res.status(409).json({
        error: 'Double-booking prevented: that date and time slot already has a confirmed session.',
      })
    }
    console.error('Bookings API error:', error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Booking request failed.' })
  }
}
