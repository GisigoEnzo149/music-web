import { Router } from 'express'
import type { Database } from '../../lib/db.js'
import { createLimiter } from '../rate-limit.js'
import { inquiryInputSchema, parse } from '../validation.js'

export function createInquiriesRouter(db: Database): Router {
  const router = Router()

  const limiter = createLimiter({
    windowMs: 10 * 60 * 1000,
    limit: 10,
    message: 'Too many messages sent. Wait a few minutes and try again.',
  })

  /** Submits a quote or booking request. */
  router.post('/', limiter, async (req, res) => {
    const input = parse(inquiryInputSchema, req.body)

    // Ignore a service id that does not exist rather than failing the request.
    let serviceId: string | null = null
    if (input.serviceId) {
      const service = await db.query<{ id: string }>(
        'SELECT id FROM services WHERE id = $1 AND is_published',
        [input.serviceId],
      )
      serviceId = service.rows[0]?.id ?? null
    }

    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO inquiries (service_id, name, email, phone, budget, preferred_date, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        serviceId,
        input.name,
        input.email,
        input.phone ?? null,
        input.budget ?? null,
        input.preferredDate ?? null,
        input.message,
      ],
    )
    res.status(201).json({ id: rows[0].id, status: 'new' })
  })

  return router
}
