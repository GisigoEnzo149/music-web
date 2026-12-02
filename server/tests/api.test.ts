import { access, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import type { Express } from 'express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { seedDemoContent } from '../db/demo-catalog.js'
import { runMigrations } from '../db/migrate.js'
import { closeDb, createDatabase, useDatabase, type Database } from '../lib/db.js'
import { hashPassword } from '../lib/password.js'

/**
 * The API contract the public pages and the administration screens are
 * written against, exercised end to end against an in-memory database and a
 * throwaway uploads folder.
 */

const ADMIN_PASSWORD = 'Test-Passphrase-2026!'

interface TestContext {
  app: Express
  db: Database
  close: () => Promise<void>
}

const exists = (file: string) =>
  access(file).then(
    () => true,
    () => false,
  )

async function createTestContext(): Promise<TestContext> {
  const db = await createDatabase({ dataDir: 'memory://' })
  useDatabase(db)
  await runMigrations(db)
  await seedDemoContent()

  await db.query(
    'INSERT INTO admin_users (username, display_name, password_hash, must_change_password) VALUES ($1, $2, $3, false)',
    ['admin', 'Test Admin', await hashPassword(ADMIN_PASSWORD)],
  )

  return {
    app: createApp(),
    db,
    async close() {
      await closeDb()
      await rm(process.env.UPLOADS_DIR!, { recursive: true, force: true }).catch(() => undefined)
    },
  }
}

async function signIn(app: Express, password = ADMIN_PASSWORD, username = 'admin'): Promise<string> {
  const res = await request(app)
    .post('/api/admin-auth')
    .send({ action: 'login', username, password })
    .expect(200)
  return res.body.token as string
}

let ctx: TestContext

beforeAll(async () => {
  ctx = await createTestContext()
})

afterAll(async () => {
  await ctx.close()
})

describe('public catalogue', () => {
  it('returns the storefront with sanitised products', async () => {
    const res = await request(ctx.app).get('/api/public-catalog?type=init').expect(200)

    expect(res.body.beats).toHaveLength(6)
    expect(res.body.kits).toHaveLength(2)
    expect(res.body.categories.length).toBeGreaterThan(0)
    expect(res.body.services.length).toBeGreaterThan(0)
    expect(res.body.siteContent.hero.headline).toBeTruthy()
    expect(res.body.settings.brand_name).toBe('A$AP Sky')

    for (const beat of res.body.beats) {
      expect(beat.licenses.length).toBeGreaterThan(0)
      expect(beat.starting_price_rwf).toBeGreaterThan(0)
      // Private file paths must never reach the public pages.
      expect(beat).not.toHaveProperty('private_master_path')
      expect(beat).not.toHaveProperty('private_additional_files')
    }
    for (const kit of res.body.kits) {
      expect(kit).not.toHaveProperty('private_files')
    }
  })

  it('serves one beat with its licences and related beats', async () => {
    const res = await request(ctx.app).get('/api/public-catalog?type=beat&slug=kigali-afterhours').expect(200)
    expect(res.body.beat.title).toBe('Kigali Afterhours')
    expect(res.body.beat.licenses).toHaveLength(4)
    expect(res.body.related).toHaveLength(4)
    expect(res.body.beat).not.toHaveProperty('private_master_path')
  })

  it('serves one sound kit and 404s on unknown slugs', async () => {
    const res = await request(ctx.app).get('/api/public-catalog?type=kit&slug=subzero-808-arsenal').expect(200)
    expect(res.body.kit.title).toBe('Subzero 808 Arsenal')
    expect(res.body.kit).not.toHaveProperty('private_files')

    const missingBeat = await request(ctx.app).get('/api/public-catalog?type=beat&slug=does-not-exist').expect(404)
    expect(missingBeat.body).toEqual({ error: 'Beat not found.' })

    const missingKit = await request(ctx.app).get('/api/public-catalog?type=kit&slug=does-not-exist').expect(404)
    expect(missingKit.body).toEqual({ error: 'Sound kit not found.' })
  })

  it('counts a play', async () => {
    const before = await request(ctx.app).get('/api/public-catalog?type=init').expect(200)
    const beatId = before.body.beats.find((beat: { slug: string }) => beat.slug === 'kigali-afterhours').id
    const beforeCount = before.body.beats.find((beat: { slug: string }) => beat.slug === 'kigali-afterhours').play_count

    await request(ctx.app).post('/api/public-catalog').send({ action: 'record_play', beat_id: beatId }).expect(200)

    const after = await request(ctx.app).get('/api/public-catalog?type=init').expect(200)
    const afterCount = after.body.beats.find((beat: { slug: string }) => beat.slug === 'kigali-afterhours').play_count
    expect(afterCount).toBe(beforeCount + 1)
  })

  it('rejects unknown public actions', async () => {
    const res = await request(ctx.app).post('/api/public-catalog').send({ action: 'nope' }).expect(400)
    expect(res.body.error).toMatch(/Invalid public action/)
  })
})

describe('administrator sign-in', () => {
  it('refuses bad credentials and issues a session token', async () => {
    await request(ctx.app)
      .post('/api/admin-auth')
      .send({ action: 'login', username: 'admin', password: 'wrong-password' })
      .expect(401)

    const token = await signIn(ctx.app)
    expect(token).toMatch(/^[0-9a-f]{64}$/)

    const who = await request(ctx.app).get('/api/admin-auth').set('Authorization', `Bearer ${token}`).expect(200)
    expect(who.body.admin.username).toBe('admin')
    expect(who.body.admin.must_change_password).toBe(false)
  })

  it('requires a token for administration', async () => {
    await request(ctx.app).get('/api/admin-auth').expect(401)
    await request(ctx.app).get('/api/admin-manage?resource=overview').expect(401)
    await request(ctx.app).get('/api/admin-manage?resource=overview').set('Authorization', 'Bearer nope').expect(401)
  })

  it('ends the session on logout', async () => {
    const token = await signIn(ctx.app)
    await request(ctx.app)
      .post('/api/admin-auth')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'logout' })
      .expect(200)
    await request(ctx.app).get('/api/admin-auth').set('Authorization', `Bearer ${token}`).expect(401)
  })

  it('forces a password change before other operations', async () => {
    await ctx.db.query(
      'INSERT INTO admin_users (username, display_name, password_hash, must_change_password) VALUES ($1, $2, $3, true)',
      ['admin-force', 'Force Change', await hashPassword(ADMIN_PASSWORD)],
    )

    const login = await request(ctx.app)
      .post('/api/admin-auth')
      .send({ action: 'login', username: 'admin-force', password: ADMIN_PASSWORD })
      .expect(200)
    const token = login.body.token as string

    const blocked = await request(ctx.app)
      .get('/api/admin-manage?resource=overview')
      .set('Authorization', `Bearer ${token}`)
      .expect(403)
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED')

    await request(ctx.app)
      .post('/api/admin-auth')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'change_password', current_password: ADMIN_PASSWORD, new_password: 'Another-Passphrase-2026!' })
      .expect(200)

    const allowed = await request(ctx.app)
      .get('/api/admin-manage?resource=overview')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(allowed.body.stats.total_beats).toBeGreaterThan(0)
  })

  it('updates the password when the current one is right', async () => {
    const token = await signIn(ctx.app)
    await request(ctx.app)
      .post('/api/admin-auth')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'change_password', current_password: 'not-the-password', new_password: 'Something-Else-2026!' })
      .expect(401)

    const weak = await request(ctx.app)
      .post('/api/admin-auth')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'change_password', current_password: ADMIN_PASSWORD, new_password: 'short' })
      .expect(400)
    expect(weak.body.error).toMatch(/at least 10 characters/)
  })
})

describe('bookings', () => {
  let bookingId: number
  const bookingRef = { date: '2030-04-12', time: '14:00' }

  it('accepts a public request and refuses an invalid one', async () => {
    const created = await request(ctx.app)
      .post('/api/bookings')
      .send({
        customer_name: 'Test Artist',
        customer_email: 'artist@example.com',
        customer_phone: '+250788111222',
        service_id: 1,
        service_name: 'Recording',
        preferred_date: bookingRef.date,
        preferred_time: bookingRef.time,
        project_description: 'A short vocal session.',
      })
      .expect(201)

    expect(created.body.booking.booking_ref).toMatch(/^SKY-BK-/)
    expect(created.body.booking.status).toBe('Pending')
    bookingId = created.body.booking.id

    await request(ctx.app)
      .post('/api/bookings')
      .send({ customer_name: 'No Email', preferred_date: bookingRef.date, preferred_time: '10:00' })
      .expect(400)
  })

  it('lists bookings for administrators and updates the status', async () => {
    const token = await signIn(ctx.app)
    const list = await request(ctx.app)
      .get('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(list.body.some((booking: { id: number }) => booking.id === bookingId)).toBe(true)

    const approved = await request(ctx.app)
      .put('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: bookingId, status: 'Approved', internal_notes: 'Confirmed by phone.' })
      .expect(200)
    expect(approved.body.status).toBe('Approved')
    expect(approved.body.internal_notes).toBe('Confirmed by phone.')
  })

  it('refuses a second confirmed session in the same slot', async () => {
    const clash = await request(ctx.app)
      .post('/api/bookings')
      .send({
        customer_name: 'Someone Else',
        customer_email: 'other@example.com',
        customer_phone: '+250788000000',
        service_name: 'Mixing',
        preferred_date: bookingRef.date,
        preferred_time: bookingRef.time,
        project_description: 'Please.',
      })
      .expect(409)
    expect(clash.body.error).toMatch(/already booked/)
  })

  it('deletes a booking', async () => {
    const token = await signIn(ctx.app)
    await request(ctx.app)
      .delete('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: bookingId })
      .expect(200)

    const list = await request(ctx.app)
      .get('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(list.body.some((booking: { id: number }) => booking.id === bookingId)).toBe(false)
  })
})

describe('checkout and payment verification', () => {
  let orderRef: string
  let accessToken: string
  let txRef: string

  it('re-prices the cart against the catalogue', async () => {
    const res = await request(ctx.app)
      .post('/api/checkout')
      .send({ action: 'validate', items: [{ item_type: 'beat', product_id: 1, license_id: 1 }] })
      .expect(200)

    expect(res.body.valid).toBe(true)
    expect(res.body.subtotal_rwf).toBe(25000)
    expect(res.body.total_rwf).toBe(25000)
    expect(res.body.items[0].title).toBe('Kigali Afterhours')

    await request(ctx.app)
      .post('/api/checkout')
      .send({ action: 'validate', items: [{ item_type: 'beat', product_id: 999, license_id: 1 }] })
      .expect(400)
  })

  it('creates a pending order without inventing a payment', async () => {
    const res = await request(ctx.app)
      .post('/api/checkout')
      .send({
        action: 'create_order',
        items: [{ item_type: 'beat', product_id: 1, license_id: 1 }],
        customer: { full_name: 'Test Artist', email: 'buyer@example.com', country: 'Rwanda', phone: '+250788111222' },
        payment_method: 'MTN Mobile Money',
      })
      .expect(201)

    expect(res.body.order_ref).toMatch(/^SKY-ORD-/)
    expect(res.body.tx_ref).toMatch(/^SKY-TX-/)
    expect(res.body.payment_status).toBe('Pending')
    expect(res.body.gateway_configured).toBe(false)

    orderRef = res.body.order_ref
    accessToken = res.body.access_token
    txRef = res.body.tx_ref

    await request(ctx.app)
      .post('/api/checkout')
      .send({
        action: 'create_order',
        items: [{ item_type: 'beat', product_id: 1, license_id: 1 }],
        customer: { full_name: 'X', email: 'x@example.com' },
        payment_method: 'Cash',
      })
      .expect(400)
  })

  it('shows the order only with its access token, before verification', async () => {
    await request(ctx.app).get(`/api/checkout?order_ref=${orderRef}&access_token=wrong`).expect(404)
    await request(ctx.app).get(`/api/checkout?order_ref=${orderRef}`).expect(400)

    const res = await request(ctx.app)
      .get(`/api/checkout?order_ref=${orderRef}&access_token=${accessToken}`)
      .expect(200)
    expect(res.body.order.payment_status).toBe('Pending')
    expect(res.body.items).toHaveLength(1)
    expect(res.body.downloads).toHaveLength(0)
  })

  it('rejects unsigned or wrong webhook signatures', async () => {
    await request(ctx.app)
      .post('/api/payments-webhook')
      .send({ event: 'charge.completed', data: { tx_ref: txRef, status: 'successful' } })
      .expect(403)

    await request(ctx.app)
      .post('/api/payments-webhook')
      .set('verif-hash', 'not-the-secret')
      .send({ event: 'charge.completed', data: { tx_ref: txRef, status: 'successful' } })
      .expect(403)
  })

  it('verifies the payment once, then releases download links', async () => {
    const first = await request(ctx.app)
      .post('/api/payments-webhook')
      .set('verif-hash', 'test-webhook-secret')
      .send({ event: 'charge.completed', data: { tx_ref: txRef, status: 'successful', id: 'FLW-TEST-1' } })
      .expect(200)
    expect(first.body.status).toBe('payment_verified')

    // A duplicate notification must not create a second set of links.
    const second = await request(ctx.app)
      .post('/api/payments-webhook')
      .set('verif-hash', 'test-webhook-secret')
      .send({ event: 'charge.completed', data: { tx_ref: txRef, status: 'successful' } })
      .expect(200)
    expect(second.body.already_verified).toBe(true)

    const status = await request(ctx.app)
      .get(`/api/checkout?order_ref=${orderRef}&access_token=${accessToken}`)
      .expect(200)
    expect(status.body.order.payment_status).toBe('Successful')
    expect(status.body.downloads).toHaveLength(1)
    expect(status.body.downloads[0].token).toMatch(/^[0-9a-f]{56}$/)
  })

  it('sends the download through a short-lived signed link and counts the use', async () => {
    const status = await request(ctx.app)
      .get(`/api/checkout?order_ref=${orderRef}&access_token=${accessToken}`)
      .expect(200)
    const token = status.body.downloads[0].token as string

    const redirect = await request(ctx.app).get(`/api/download?token=${token}`).expect(302)
    expect(redirect.headers.location).toMatch(/^\/api\/storage\/object\//)

    const file = await request(ctx.app).get(redirect.headers.location).expect(200)
    expect(file.headers['content-disposition']).toMatch(/attachment/)
    expect(file.body.length).toBeGreaterThan(1000)

    // Invalid, expired and exhausted links are refused with their own codes.
    await request(ctx.app).get('/api/download?token=deadbeef').expect(403)
    await request(ctx.app).get('/api/download').expect(400)

    const { rows } = await ctx.db.query<{ download_count: number; max_downloads: number }>(
      'SELECT download_count, max_downloads FROM download_tokens WHERE token = $1',
      [token],
    )
    expect(rows[0].download_count).toBe(1)

    // Spend the remaining attempts, then expect the rate-limit style refusal.
    for (let i = rows[0].download_count; i < rows[0].max_downloads; i += 1) {
      await request(ctx.app).get(`/api/download?token=${token}`).expect(302)
    }
    const exhausted = await request(ctx.app).get(`/api/download?token=${token}`).expect(429)
    expect(exhausted.body.error).toMatch(/Maximum download attempts/)

    // An expired link reports Gone even when attempts remain.
    const expired = await request(ctx.app)
      .post('/api/admin-manage?resource=deliveries')
      .set('Authorization', `Bearer ${await signIn(ctx.app)}`)
      .send({ action: 'reissue_token', token_id: status.body.downloads[0].id })
      .expect(200)
    await ctx.db.query('UPDATE download_tokens SET expires_at = now() - interval \'1 hour\' WHERE id = $1', [
      expired.body.id,
    ])
    await request(ctx.app).get(`/api/download?token=${expired.body.token}`).expect(410)
  })
})

describe('administration screens', () => {
  let token: string
  let newBeatId: number
  let templateId: number

  beforeAll(async () => {
    token = await signIn(ctx.app)
  })

  it('builds the dashboard overview', async () => {
    const res = await request(ctx.app)
      .get('/api/admin-manage?resource=overview')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(res.body.stats.total_beats).toBe(6)
    expect(res.body.stats.successful_payments).toBeGreaterThan(0)
    expect(res.body.stats.verified_revenue_rwf).toBeGreaterThan(0)
    expect(res.body.series.length).toBe(14)
    expect(res.body.recent_orders.length).toBeGreaterThan(0)
    expect(res.body.integrations).toBeTruthy()
  })

  it('lists beats with licences and returns one beat by id', async () => {
    const list = await request(ctx.app)
      .get('/api/admin-manage?resource=beats')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(list.body).toHaveLength(6)
    expect(list.body[0].licenses.length).toBeGreaterThan(0)

    const single = await request(ctx.app)
      .get('/api/admin-manage?resource=beats&id=1')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(single.body.licenses).toHaveLength(4)
    // The administration screens do see the private fields.
    expect(single.body).toHaveProperty('private_master_path')

    await request(ctx.app)
      .get('/api/admin-manage?resource=beats&id=9999')
      .set('Authorization', `Bearer ${token}`)
      .expect(404)
  })

  it('creates, updates and duplicates a beat', async () => {
    const created = await request(ctx.app)
      .post('/api/admin-manage?resource=beats')
      .set('Authorization', `Bearer ${token}`)
      .send({
        beat: {
          title: 'Test Pattern',
          genre: 'Trap',
          bpm: 140,
          musical_key: 'A Minor',
          status: 'draft',
        },
        licenses: [
          { name: 'Basic Lease', tier_type: 'Basic', price_rwf: 30000, is_enabled: true },
          { name: 'Exclusive', tier_type: 'Exclusive', price_rwf: 500000, is_enabled: true },
        ],
      })
      .expect(201)
    newBeatId = created.body.id
    expect(created.body.slug).toBe('test-pattern')
    expect(created.body.starting_price_rwf).toBe(30000)

    const published = await request(ctx.app)
      .put('/api/admin-manage?resource=beats')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: newBeatId, quick_status: 'published' })
      .expect(200)
    expect(published.body.status).toBe('published')

    const updated = await request(ctx.app)
      .put('/api/admin-manage?resource=beats')
      .set('Authorization', `Bearer ${token}`)
      .send({
        id: newBeatId,
        beat: { ...created.body, title: 'Test Pattern Edited', bpm: 141 },
        licenses: [{ name: 'Only One', tier_type: 'Premium', price_rwf: 45000, is_enabled: true }],
      })
      .expect(200)
    expect(updated.body.title).toBe('Test Pattern Edited')
    expect(updated.body.starting_price_rwf).toBe(45000)

    const detail = await request(ctx.app)
      .get(`/api/admin-manage?resource=beats&id=${newBeatId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(detail.body.licenses).toHaveLength(1)

    const duplicate = await request(ctx.app)
      .post('/api/admin-manage?resource=beats')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'duplicate', beat_id: newBeatId })
      .expect(201)
    expect(duplicate.body.title).toBe('Test Pattern Edited (Copy)')
    expect(duplicate.body.status).toBe('draft')
  })

  it('archives a beat that has historical orders instead of deleting it', async () => {
    // Beat 1 was bought in the checkout tests.
    const res = await request(ctx.app)
      .delete('/api/admin-manage?resource=beats')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: 1 })
      .expect(200)
    expect(res.body.archived).toBe(true)

    const detail = await request(ctx.app)
      .get('/api/admin-manage?resource=beats&id=1')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(detail.body.status).toBe('archived')

    // A beat with no orders can be removed outright.
    await request(ctx.app)
      .delete('/api/admin-manage?resource=beats')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: newBeatId })
      .expect(200)
    await request(ctx.app)
      .get(`/api/admin-manage?resource=beats&id=${newBeatId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404)
  })

  it('manages categories and licence templates', async () => {
    const category = await request(ctx.app)
      .post('/api/admin-manage?resource=categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Test Category', type: 'kit', description: 'For tests.', sort_order: 9 })
      .expect(201)
    expect(category.body.slug).toBe('test-category')

    const renamed = await request(ctx.app)
      .put('/api/admin-manage?resource=categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: category.body.id, name: 'Renamed Category', is_active: false })
      .expect(200)
    expect(renamed.body.name).toBe('Renamed Category')
    expect(renamed.body.is_active).toBe(false)

    const template = await request(ctx.app)
      .post('/api/admin-manage?resource=license_templates')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Test Tier', tier_type: 'Premium', default_price_rwf: 75000 })
      .expect(201)
    templateId = template.body.id

    const updatedTemplate = await request(ctx.app)
      .put('/api/admin-manage?resource=license_templates')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: templateId, template: { name: 'Test Tier', tier_type: 'Premium', default_price_rwf: 80000 } })
      .expect(200)
    expect(updatedTemplate.body.default_price_rwf).toBe(80000)

    await request(ctx.app)
      .delete('/api/admin-manage?resource=license_templates')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: templateId })
      .expect(200)
  })

  it('enriches orders with items and download links', async () => {
    const res = await request(ctx.app)
      .get('/api/admin-manage?resource=orders')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(res.body.length).toBeGreaterThan(0)
    const order = res.body[0]
    expect(order.items.length).toBeGreaterThan(0)
    expect(Array.isArray(order.download_tokens)).toBe(true)
  })

  it('derives customers from orders and bookings', async () => {
    const res = await request(ctx.app)
      .get('/api/admin-manage?resource=customers')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    const buyer = res.body.find((customer: { email: string }) => customer.email === 'buyer@example.com')
    expect(buyer).toBeTruthy()
    expect(buyer.verified_spend_rwf).toBeGreaterThan(0)
  })

  it('lists payments', async () => {
    const res = await request(ctx.app)
      .get('/api/admin-manage?resource=payments')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(res.body[0].status).toBe('Successful')
    expect(res.body[0].tx_ref).toMatch(/^SKY-TX-/)
  })

  it('administers e-mail records and download links', async () => {
    const list = await request(ctx.app)
      .get('/api/admin-manage?resource=deliveries')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(list.body.emails.length).toBeGreaterThan(0)
    expect(list.body.tokens.length).toBeGreaterThan(0)
    expect(list.body.integrations.email_service_configured).toBe(false)

    const email = list.body.emails[0]
    const retried = await request(ctx.app)
      .post('/api/admin-manage?resource=deliveries')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'resend_email', email_id: email.id })
      .expect(200)
    expect(retried.body.attempts).toBe((email.attempts || 0) + 1)
    expect(retried.body.status).toMatch(/Blocked/)

    const tokenRow = list.body.tokens[0]
    const revoked = await request(ctx.app)
      .post('/api/admin-manage?resource=deliveries')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'revoke_token', token_id: tokenRow.id })
      .expect(200)
    expect(revoked.body.is_revoked).toBe(true)

    const reissued = await request(ctx.app)
      .post('/api/admin-manage?resource=deliveries')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'reissue_token', token_id: tokenRow.id })
      .expect(200)
    expect(reissued.body.is_revoked).toBe(false)
    expect(reissued.body.token).not.toBe(tokenRow.token)

    const preview = await request(ctx.app)
      .post('/api/admin-manage?resource=deliveries')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'preview_order_email', order_id: 1 })
      .expect(200)
    expect(preview.body.html).toContain('SKY-ORD-')
  })

  it('reads and writes page content and services', async () => {
    const initial = await request(ctx.app)
      .get('/api/admin-manage?resource=content')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(initial.body.content.hero).toBeTruthy()
    expect(initial.body.services).toHaveLength(4)

    const saved = await request(ctx.app)
      .put('/api/admin-manage?resource=content')
      .set('Authorization', `Bearer ${token}`)
      .send({ section_key: 'hero', content: { ...initial.body.content.hero, headline: 'TEST HEADLINE.' } })
      .expect(200)
    expect(saved.body.content.headline).toBe('TEST HEADLINE.')

    const service = await request(ctx.app)
      .put('/api/admin-manage?resource=content')
      .set('Authorization', `Bearer ${token}`)
      .send({ service: { ...initial.body.services[0], starting_price_rwf: 99000 } })
      .expect(200)
    expect(service.body.starting_price_rwf).toBe(99000)
  })

  it('reads and writes store settings', async () => {
    const current = await request(ctx.app)
      .get('/api/admin-manage?resource=settings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(current.body.settings.brand_name).toBe('A$AP Sky')

    const saved = await request(ctx.app)
      .put('/api/admin-manage?resource=settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ settings: { ...current.body.settings, contact_phone: '+250788999999' } })
      .expect(200)
    expect(saved.body.settings.contact_phone).toBe('+250788999999')
  })

  it('returns the audit log and refuses unknown resources', async () => {
    const res = await request(ctx.app)
      .get('/api/admin-manage?resource=activity')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(res.body.length).toBeGreaterThan(0)
    expect(res.body.length).toBeLessThanOrEqual(200)

    const unknown = await request(ctx.app)
      .get('/api/admin-manage?resource=nope')
      .set('Authorization', `Bearer ${token}`)
      .expect(400)
    expect(unknown.body.error).toMatch(/Unknown admin resource/)
  })
})

describe('media library and signed storage', () => {
  let token: string

  beforeAll(async () => {
    token = await signIn(ctx.app)
  })

  it('requires an administrator', async () => {
    await request(ctx.app).get('/api/admin-upload').expect(401)
    await request(ctx.app).post('/api/admin-upload').send({ action: 'create_upload_url' }).expect(401)
  })

  it('refuses unsupported formats and oversized files', async () => {
    const badFormat = await request(ctx.app)
      .post('/api/admin-upload')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'create_upload_url', filename: 'virus.exe', size_bytes: 10, media_category: 'artwork' })
      .expect(400)
    expect(badFormat.body.error).toMatch(/Unsupported file format/)

    const tooBig = await request(ctx.app)
      .post('/api/admin-upload')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'create_upload_url', filename: 'huge.png', size_bytes: 20 * 1024 * 1024, media_category: 'artwork' })
      .expect(400)
    expect(tooBig.body.error).toMatch(/maximum allowed size/)
  })

  it('runs the two-step upload and registers the file', async () => {
    const signed = await request(ctx.app)
      .post('/api/admin-upload')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'create_upload_url', filename: 'cover.png', mime_type: 'image/png', size_bytes: 4, media_category: 'artwork' })
      .expect(200)

    expect(signed.body.signed_url).toMatch(/^\/api\/storage\/upload\//)
    expect(signed.body.is_private).toBe(false)
    expect(signed.body.public_url).toMatch(/^\/uploads\//)

    await request(ctx.app)
      .put(signed.body.signed_url)
      .set('Content-Type', 'image/png')
      .send(Buffer.from([1, 2, 3, 4]))
      .expect(200)

    const confirmed = await request(ctx.app)
      .post('/api/admin-upload')
      .set('Authorization', `Bearer ${token}`)
      .send({
        action: 'confirm_upload',
        filename: 'cover.png',
        mime_type: 'image/png',
        size_bytes: 999, // the size on disk is what gets recorded
        media_category: 'artwork',
        storage_path: signed.body.storage_path,
      })
      .expect(201)

    expect(confirmed.body.size_bytes).toBe(4)
    expect(confirmed.body.public_url).toBe(signed.body.public_url)

    const target = path.join(process.env.UPLOADS_DIR!, 'public', signed.body.storage_path)
    expect((await stat(target)).size).toBe(4)

    // The file is reachable at its public address.
    await request(ctx.app).get(signed.body.public_url).expect(200)

    // And listed in the library.
    const list = await request(ctx.app)
      .get('/api/admin-upload?category=artwork&visibility=public')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(list.body.some((row: { id: number }) => row.id === confirmed.body.id)).toBe(true)

    // An unlinked file can be removed, which also removes it from disk.
    await request(ctx.app)
      .delete('/api/admin-upload')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: confirmed.body.id })
      .expect(200)
    expect(await exists(target)).toBe(false)
  })

  it('keeps private masters out of public reach', async () => {
    const signed = await request(ctx.app)
      .post('/api/admin-upload')
      .set('Authorization', `Bearer ${token}`)
      .send({
        action: 'create_upload_url',
        filename: 'master.wav',
        mime_type: 'audio/wav',
        size_bytes: 8,
        media_category: 'beat_master',
      })
      .expect(200)
    expect(signed.body.is_private).toBe(true)
    expect(signed.body.public_url).toBeNull()
    expect(signed.body.storage_bucket).toBe('asap-private')

    await request(ctx.app)
      .put(signed.body.signed_url)
      .set('Content-Type', 'audio/wav')
      .send(Buffer.from([0, 1, 2, 3, 4, 5, 6, 7]))
      .expect(200)

    const confirmed = await request(ctx.app)
      .post('/api/admin-upload')
      .set('Authorization', `Bearer ${token}`)
      .send({
        action: 'confirm_upload',
        filename: 'master.wav',
        mime_type: 'audio/wav',
        size_bytes: 8,
        media_category: 'beat_master',
        storage_path: signed.body.storage_path,
        associated_type: 'beat',
        associated_id: 1,
        associated_title: 'Kigali Afterhours',
      })
      .expect(201)

    // Private files have no public address at all.
    await request(ctx.app).get(`/uploads/${signed.body.storage_path}`).expect(404)

    // Linked files cannot be deleted from under their product.
    const blocked = await request(ctx.app)
      .delete('/api/admin-upload')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: confirmed.body.id })
      .expect(409)
    expect(blocked.body.error).toMatch(/associated with/)

    // An administrator can still fetch it through the signed admin link.
    const download = await request(ctx.app)
      .get(`/api/download?admin_media_id=${confirmed.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(download.body.url).toMatch(/^\/api\/storage\/object\//)
    expect(download.body.filename).toBe('master.wav')

    const file = await request(ctx.app).get(download.body.url).expect(200)
    expect(file.body.length).toBe(8)
  })

  it('refuses upload and object links that are not valid grants', async () => {
    await request(ctx.app).put('/api/storage/upload/not-a-grant').send('data').expect(403)
    await request(ctx.app).get('/api/storage/object/not-a-grant').expect(410)
  })
})

describe('unknown endpoints', () => {
  it('answers JSON 404 under /api', async () => {
    const res = await request(ctx.app).get('/api/does-not-exist').expect(404)
    expect(res.body.error).toMatch(/not found/)
  })
})
