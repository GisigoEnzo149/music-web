import { access, mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { Express } from 'express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { seedDemoCatalog } from '../db/demo-catalog.js'
import { runMigrations } from '../db/migrate.js'
import { createDatabase, type Database } from '../lib/db.js'
import { createApp, errorHandler } from '../server/app.js'
import type { UploadDirs } from '../server/uploads.js'

// A throwaway password for the test database only. It protects nothing real.
const ADMIN = { fullName: 'Test Admin', email: 'admin@test.local', password: 'Test-Passphrase-2026!' }

interface TestApp {
  app: Express
  db: Database
  dirs: UploadDirs
  close: () => Promise<void>
}

async function createTestApp(options: { demo?: boolean } = {}): Promise<TestApp> {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'asapsky-test-'))
  const dirs = { publicDir: path.join(tmp, 'public'), privateDir: path.join(tmp, 'private') }
  const db = await createDatabase({ dataDir: 'memory://' })
  await runMigrations(db)
  if (options.demo) await seedDemoCatalog(db, dirs)

  const app = createApp({ db, dirs })
  app.use(errorHandler)

  return {
    app,
    db,
    dirs,
    async close() {
      await db.close()
      await rm(tmp, { recursive: true, force: true })
    },
  }
}

const exists = (file: string) =>
  access(file).then(
    () => true,
    () => false,
  )

describe('first-run setup and sign-in', () => {
  let ctx: TestApp

  beforeAll(async () => {
    ctx = await createTestApp()
  })
  afterAll(() => ctx.close())

  it('reports that setup is needed on an empty database', async () => {
    const res = await request(ctx.app).get('/api/auth/setup-status').expect(200)
    expect(res.body).toEqual({ needsSetup: true })
  })

  it('rejects a weak admin password', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/setup')
      .send({ fullName: ADMIN.fullName, email: ADMIN.email, password: 'password123' })
      .expect(400)
    expect(res.body.error.code).toBe('validation_error')
  })

  it('creates the first admin, signs them in and closes setup', async () => {
    const agent = request.agent(ctx.app)
    const res = await agent.post('/api/auth/setup').send(ADMIN).expect(201)
    expect(res.body.user.email).toBe(ADMIN.email)
    expect(res.headers['set-cookie']?.[0]).toMatch(/asap_sky_session=.*HttpOnly/i)

    const me = await agent.get('/api/auth/me').expect(200)
    expect(me.body.user.email).toBe(ADMIN.email)

    const status = await request(ctx.app).get('/api/auth/setup-status').expect(200)
    expect(status.body).toEqual({ needsSetup: false })
  })

  it('refuses a second setup', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/setup')
      .send({ fullName: 'Intruder', email: 'other@test.local', password: 'Another-Passphrase-9!' })
      .expect(409)
    expect(res.body.error.code).toBe('conflict')
  })

  it('rejects a wrong password and accepts the right one', async () => {
    await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: ADMIN.email, password: 'Wrong-Passphrase-1!' })
      .expect(401)

    const agent = request.agent(ctx.app)
    const res = await agent
      .post('/api/auth/login')
      .send({ email: ADMIN.email, password: ADMIN.password })
      .expect(200)
    expect(res.body.user.fullName).toBe(ADMIN.fullName)
  })

  it('does not reveal whether an email is registered', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.local', password: 'Wrong-Passphrase-1!' })
      .expect(401)
    expect(res.body.error.message).toBe('Invalid email or password.')
  })

  it('signs out and clears the session', async () => {
    const agent = request.agent(ctx.app)
    await agent.post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.password }).expect(200)
    await agent.post('/api/auth/logout').expect(204)
    const me = await agent.get('/api/auth/me').expect(200)
    expect(me.body.user).toBeNull()
  })

  it('changes the password and signs out other devices', async () => {
    const first = request.agent(ctx.app)
    await first.post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.password }).expect(200)
    const second = request.agent(ctx.app)
    await second.post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.password }).expect(200)

    await first
      .post('/api/auth/change-password')
      .send({ currentPassword: 'Wrong-Passphrase-1!', newPassword: 'Brand-New-Passphrase-2!' })
      .expect(401)

    await first
      .post('/api/auth/change-password')
      .send({ currentPassword: ADMIN.password, newPassword: 'Brand-New-Passphrase-2!' })
      .expect(204)

    const other = await second.get('/api/auth/me').expect(200)
    expect(other.body.user).toBeNull()
    const stillIn = await first.get('/api/auth/me').expect(200)
    expect(stillIn.body.user.email).toBe(ADMIN.email)

    await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: ADMIN.email, password: 'Brand-New-Passphrase-2!' })
      .expect(200)
  })

  it('locks the account after repeated failures', async () => {
    for (let attempt = 0; attempt < 8; attempt++) {
      await request(ctx.app)
        .post('/api/auth/login')
        .send({ email: ADMIN.email, password: 'Wrong-Passphrase-1!' })
        .expect(401)
    }
    const res = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: ADMIN.email, password: 'Brand-New-Passphrase-2!' })
      .expect(423)
    expect(res.body.error.code).toBe('account_locked')
  })
})

describe('storefront, admin and orders', () => {
  let ctx: TestApp
  let admin: ReturnType<typeof request.agent>
  let beatId: string
  let orderNumber: string
  let orderItemId: string

  beforeAll(async () => {
    ctx = await createTestApp({ demo: true })
    admin = request.agent(ctx.app)
    await admin.post('/api/auth/setup').send(ADMIN).expect(201)
  })
  afterAll(() => ctx.close())

  // ---------------------------------------------------------------- storefront

  it('lists the demo beats with numeric prices', async () => {
    const res = await request(ctx.app).get('/api/beats').expect(200)
    expect(res.body).toHaveLength(6)
    expect(typeof res.body[0].price).toBe('number')
    expect(res.body[0].previewUrl).toMatch(/^\/uploads\/audio\/demo-/)
  })

  it('filters beats by genre and search', async () => {
    const trap = await request(ctx.app).get('/api/beats?genre=Trap').expect(200)
    expect(trap.body.every((beat: { genre: string }) => beat.genre === 'Trap')).toBe(true)

    const search = await request(ctx.app).get('/api/beats?search=skyline').expect(200)
    expect(search.body).toHaveLength(1)
    expect(search.body[0].slug).toBe('skyline-run')
  })

  it('rejects an unknown sort order instead of interpolating it', async () => {
    await request(ctx.app).get('/api/beats?sort=price;DROP%20TABLE%20beats').expect(400)
  })

  it('serves a single beat and 404s an unknown slug', async () => {
    const res = await request(ctx.app).get('/api/beats/skyline-run').expect(200)
    expect(res.body.title).toBe('Skyline Run')
    await request(ctx.app).get('/api/beats/not-a-beat').expect(404)
  })

  it('lists kits and services', async () => {
    const kits = await request(ctx.app).get('/api/kits').expect(200)
    expect(kits.body).toHaveLength(3)
    const services = await request(ctx.app).get('/api/services').expect(200)
    expect(services.body).toHaveLength(3)
    expect(services.body[0].features.length).toBeGreaterThan(0)
  })

  it('streams the audio preview with range support', async () => {
    const res = await request(ctx.app)
      .get('/uploads/audio/demo-skyline-run.wav')
      .set('Range', 'bytes=0-99')
      .expect(206)
    expect(res.headers['content-type']).toMatch(/audio\/(wav|x-wav|wave)/)
    expect(Number(res.headers['content-length'])).toBe(100)
  })

  // -------------------------------------------------------------------- admin

  it('requires a session for admin routes', async () => {
    await request(ctx.app).get('/api/admin/beats').expect(401)
    await request(ctx.app).get('/api/admin/stats').expect(401)
  })

  it('creates a beat with an uploaded preview', async () => {
    const res = await admin
      .post('/api/admin/beats')
      .field('data', JSON.stringify({ title: 'Test Beat', genre: 'Trap', bpm: 128, musicalKey: 'C minor', price: 19.99 }))
      .attach('preview', Buffer.from('RIFF....WAVEfmt '), { filename: 'preview.wav', contentType: 'audio/wav' })
      .expect(201)

    expect(res.body.slug).toBe('test-beat')
    expect(res.body.previewUrl).toMatch(/^\/uploads\/audio\/[0-9a-f-]+\.wav$/)
    expect(res.body.hasDownload).toBe(false)
    beatId = res.body.id

    const file = path.join(ctx.dirs.publicDir, res.body.previewUrl.replace('/uploads/', ''))
    expect(await exists(file)).toBe(true)
    await request(ctx.app).get(res.body.previewUrl).expect(200)
  })

  it('requires a preview when creating a beat', async () => {
    const res = await admin
      .post('/api/admin/beats')
      .field('data', JSON.stringify({ title: 'No Audio', genre: 'Trap', bpm: 128, musicalKey: 'C minor', price: 9.99 }))
      .expect(400)
    expect(res.body.error.message).toMatch(/audio preview/i)
  })

  it('rejects a file type that is not allowed', async () => {
    const res = await admin
      .post('/api/admin/beats')
      .field('data', JSON.stringify({ title: 'Bad Cover', genre: 'Trap', bpm: 128, musicalKey: 'C minor', price: 9.99 }))
      .attach('preview', Buffer.from('RIFF....WAVEfmt '), { filename: 'ok.wav', contentType: 'audio/wav' })
      .attach('cover', Buffer.from('<script>alert(1)</script>'), { filename: 'evil.svg', contentType: 'image/svg+xml' })
      .expect(400)
    expect(res.body.error.code).toBe('unsupported_file_type')
  })

  it('rejects invalid values', async () => {
    const res = await admin
      .post('/api/admin/beats')
      .field('data', JSON.stringify({ title: 'Too Fast', genre: 'Trap', bpm: 900, musicalKey: 'C minor', price: -5 }))
      .attach('preview', Buffer.from('RIFF....WAVEfmt '), { filename: 'ok.wav', contentType: 'audio/wav' })
      .expect(400)
    const fields = res.body.error.details.map((detail: { path: string }) => detail.path)
    expect(fields).toContain('bpm')
    expect(fields).toContain('price')
  })

  it('updates a beat from a JSON body', async () => {
    const res = await admin
      .patch(`/api/admin/beats/${beatId}`)
      .send({ title: 'Test Beat', genre: 'Drill', bpm: 130, musicalKey: 'D minor', price: 24.5, isPublished: false })
      .expect(200)
    expect(res.body.price).toBe(24.5)
    expect(res.body.isPublished).toBe(false)
    expect(res.body.slug).toBe('test-beat')

    // Unpublished beats disappear from the storefront.
    await request(ctx.app).get('/api/beats/test-beat').expect(404)
  })

  it('replaces a file and deletes the old one', async () => {
    const before = await admin.get('/api/admin/beats').expect(200)
    const oldUrl = before.body.find((beat: { id: string }) => beat.id === beatId).previewUrl
    const oldFile = path.join(ctx.dirs.publicDir, oldUrl.replace('/uploads/', ''))

    const res = await admin
      .patch(`/api/admin/beats/${beatId}`)
      .field('data', JSON.stringify({ title: 'Test Beat', genre: 'Drill', bpm: 130, musicalKey: 'D minor', price: 24.5 }))
      .attach('preview', Buffer.from('RIFF....WAVEfmt new'), { filename: 'new.wav', contentType: 'audio/wav' })
      .expect(200)

    expect(res.body.previewUrl).not.toBe(oldUrl)
    expect(await exists(oldFile)).toBe(false)
  })

  it('creates, updates and deletes a service', async () => {
    const created = await admin
      .post('/api/admin/services')
      .send({ name: 'Podcast Editing', priceFrom: 60, features: ['Noise cleanup', 'Music bed'], turnaroundDays: 2 })
      .expect(201)
    expect(created.body.features).toEqual(['Noise cleanup', 'Music bed'])

    const updated = await admin
      .patch(`/api/admin/services/${created.body.id}`)
      .send({ name: 'Podcast Editing', priceFrom: 75, features: ['Noise cleanup'], sortOrder: 9 })
      .expect(200)
    expect(updated.body.priceFrom).toBe(75)
    expect(updated.body.sortOrder).toBe(9)

    await admin.delete(`/api/admin/services/${created.body.id}`).expect(204)
    await admin.patch(`/api/admin/services/${created.body.id}`).send({ name: 'Gone' }).expect(404)
  })

  it('creates a kit and stores its download privately', async () => {
    const zip = Buffer.concat([Buffer.from('PK'), Buffer.from([3, 4]), Buffer.from(' demo zip content')])
    const res = await admin
      .post('/api/admin/kits')
      .field('data', JSON.stringify({ title: 'Test Kit', category: 'Drum Kit', price: 15, sampleCount: 40 }))
      .attach('download', zip, { filename: 'kit.zip', contentType: 'application/zip' })
      .expect(201)

    expect(res.body.hasDownload).toBe(true)
    expect(res.body.fileSizeBytes).toBe(zip.length)
    // The private file must not be reachable from the public uploads folder.
    await request(ctx.app).get('/uploads/kits/anything.zip').expect(404)
  })

  // ------------------------------------------------------------------- orders

  it('creates an order priced by the server', async () => {
    const beats = await request(ctx.app).get('/api/beats').expect(200)
    const beat = beats.body.find((item: { slug: string }) => item.slug === 'skyline-run')
    const kits = await request(ctx.app).get('/api/kits').expect(200)
    const kit = kits.body.find((item: { slug: string }) => item.slug === 'sky-drums-vol-1')

    const res = await request(ctx.app)
      .post('/api/orders')
      .send({
        customerName: 'Jane Artist',
        customerEmail: 'Jane@Example.com',
        // A price sent by the browser is ignored: totals come from the database.
        items: [
          { kind: 'beat', id: beat.id, price: 0 },
          { kind: 'kit', id: kit.id },
          { kind: 'beat', id: beat.id },
        ],
      })
      .expect(201)

    expect(res.body.total).toBeCloseTo(beat.price + kit.price, 2)
    expect(res.body.orderNumber).toMatch(/^SKY-\d{8}-[A-Z0-9]{6}$/)
    orderNumber = res.body.orderNumber
  })

  it('refuses an item that does not exist', async () => {
    const res = await request(ctx.app)
      .post('/api/orders')
      .send({
        customerName: 'Jane Artist',
        customerEmail: 'jane@example.com',
        items: [{ kind: 'beat', id: '00000000-0000-4000-8000-000000000000' }],
      })
      .expect(400)
    expect(res.body.error.code).toBe('product_unavailable')
  })

  it('looks an order up only with the matching email', async () => {
    await request(ctx.app)
      .post('/api/orders/lookup')
      .send({ orderNumber, email: 'someone-else@example.com' })
      .expect(404)

    const res = await request(ctx.app)
      .post('/api/orders/lookup')
      .send({ orderNumber: orderNumber.toLowerCase(), email: 'jane@example.com' })
      .expect(200)
    expect(res.body.order.status).toBe('pending')
    expect(res.body.items).toHaveLength(2)
    orderItemId = res.body.items.find((item: { kind: string }) => item.kind === 'beat').id
  })

  it('blocks downloads until the order is paid', async () => {
    const res = await request(ctx.app)
      .post(`/api/orders/${orderNumber}/items/${orderItemId}/download`)
      .send({ email: 'jane@example.com' })
      .expect(409)
    expect(res.body.error.code).toBe('order_not_paid')
  })

  it('shows the order to the admin and marks it paid', async () => {
    const list = await admin.get('/api/admin/orders').expect(200)
    expect(list.body).toHaveLength(1)
    expect(list.body[0].items).toHaveLength(2)

    const updated = await admin
      .patch(`/api/admin/orders/${list.body[0].id}`)
      .send({ status: 'paid' })
      .expect(200)
    expect(updated.body.paidAt).not.toBeNull()
  })

  it('releases the file once the order is paid', async () => {
    const res = await request(ctx.app)
      .post(`/api/orders/${orderNumber}/items/${orderItemId}/download`)
      .send({ email: 'jane@example.com' })
      .expect(200)
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="?skyline-run\.wav"?/)
    expect(Number(res.headers['content-length'])).toBeGreaterThan(1000)
  })

  it('keeps the order history when a product is deleted', async () => {
    const beats = await request(ctx.app).get('/api/beats').expect(200)
    const ordered = beats.body.find((beat: { slug: string }) => beat.slug === 'skyline-run')
    await admin.delete(`/api/admin/beats/${ordered.id}`).expect(204)

    const res = await request(ctx.app)
      .post('/api/orders/lookup')
      .send({ orderNumber, email: 'jane@example.com' })
      .expect(200)
    expect(res.body.items.map((item: { title: string }) => item.title)).toContain('Skyline Run')
  })

  // ---------------------------------------------------------------- inquiries

  it('stores an inquiry and lets the admin triage it', async () => {
    const services = await request(ctx.app).get('/api/services').expect(200)
    const created = await request(ctx.app)
      .post('/api/inquiries')
      .send({
        serviceId: services.body[0].id,
        name: 'Sam Producer',
        email: 'sam@example.com',
        phone: '+250 700 000 000',
        budget: 200,
        preferredDate: '2026-12-20',
        message: 'I need a mix and master for a four-track EP.',
      })
      .expect(201)
    expect(created.body.status).toBe('new')

    await request(ctx.app)
      .post('/api/inquiries')
      .send({ name: 'Sam', email: 'not-an-email', message: 'short' })
      .expect(400)

    const list = await admin.get('/api/admin/inquiries').expect(200)
    expect(list.body).toHaveLength(1)
    expect(list.body[0].serviceName).toBe(services.body[0].name)
    expect(list.body[0].preferredDate).toBe('2026-12-20')

    const updated = await admin
      .patch(`/api/admin/inquiries/${list.body[0].id}`)
      .send({ status: 'quoted', adminNotes: 'Sent a quote by email.' })
      .expect(200)
    expect(updated.body.status).toBe('quoted')
  })

  it('summarises the business for the dashboard', async () => {
    const res = await admin.get('/api/admin/stats').expect(200)
    expect(res.body.counts.orders).toBe(1)
    expect(res.body.counts.revenue).toBeGreaterThan(0)
    expect(res.body.counts.beats).toBe(6)
    expect(res.body.recentOrders).toHaveLength(1)
    expect(res.body.recentInquiries).toHaveLength(1)
  })

  it('returns JSON for unknown API routes', async () => {
    const res = await request(ctx.app).get('/api/nope').expect(404)
    expect(res.body.error.code).toBe('not_found')
  })
})
