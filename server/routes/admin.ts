import { Router, type Request, type RequestHandler } from 'express'
import { z } from 'zod'
import type { Database } from '../../lib/db.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { uniqueSlug } from '../../lib/slug.js'
import {
  toAdminBeat,
  toAdminKit,
  toAdminService,
  toInquiry,
  toMoney,
  toOrder,
  toOrderItem,
  type BeatRow,
  type InquiryRow,
  type KitRow,
  type OrderItemRow,
  type OrderRow,
  type ServiceRow,
} from '../dto.js'
import {
  createUploadMiddleware,
  getUploadedFile,
  removeStoredFile,
  PUBLIC_PREFIX,
  type FileFieldSpec,
  type UploadDirs,
} from '../uploads.js'
import {
  beatInputSchema,
  idParamSchema,
  inquiryUpdateSchema,
  kitInputSchema,
  orderStatusSchema,
  parse,
  serviceInputSchema,
} from '../validation.js'

type TableName = 'beats' | 'kits' | 'services'

/**
 * One editable catalogue table. The same create/read/update/delete code runs
 * for beats, kits and services; only the columns and files differ.
 */
interface ResourceDefinition<TInput, TRow> {
  table: TableName
  schema: z.ZodType<TInput>
  /** Where the slug comes from when the admin does not type one. */
  slugFrom: (input: TInput) => string
  explicitSlug: (input: TInput) => string | undefined
  /** Input fields to database columns. Column names are constants, never user input. */
  toRow: (input: TInput) => Record<string, unknown>
  fileFields: FileFieldSpec[]
  fileColumns: Record<string, (file: Express.Multer.File, folder: string) => Record<string, unknown>>
  /** Columns holding a file path; the file is deleted when replaced or removed. */
  filePathColumns: string[]
  finalize?: (input: TInput, row: Record<string, unknown>, mode: 'create' | 'update') => void
  toDto: (row: TRow) => unknown
}

type BeatInput = z.infer<typeof beatInputSchema>
type KitInput = z.infer<typeof kitInputSchema>
type ServiceInput = z.infer<typeof serviceInputSchema>

const publicFile = (file: Express.Multer.File, folder: string) => `${PUBLIC_PREFIX}${folder}/${file.filename}`
const privateFile = (file: Express.Multer.File, folder: string) => `${folder}/${file.filename}`

const beatsResource: ResourceDefinition<BeatInput, BeatRow> = {
  table: 'beats',
  schema: beatInputSchema,
  slugFrom: (input) => input.title,
  explicitSlug: (input) => input.slug,
  toRow: (input) => ({
    title: input.title,
    description: input.description,
    genre: input.genre,
    bpm: input.bpm,
    musical_key: input.musicalKey,
    duration_seconds: input.durationSeconds ?? null,
    price: input.price,
    license_label: input.licenseLabel,
    is_featured: input.isFeatured,
    is_published: input.isPublished,
  }),
  fileFields: [
    { name: 'preview', kind: 'audio', visibility: 'public', folder: 'audio', label: 'audio preview' },
    { name: 'cover', kind: 'image', visibility: 'public', folder: 'covers', label: 'cover image' },
    { name: 'download', kind: 'file', visibility: 'private', folder: 'beats', label: 'download file' },
  ],
  fileColumns: {
    preview: (file, folder) => ({ preview_url: publicFile(file, folder) }),
    cover: (file, folder) => ({ cover_url: publicFile(file, folder) }),
    download: (file, folder) => ({ download_path: privateFile(file, folder) }),
  },
  filePathColumns: ['preview_url', 'cover_url', 'download_path'],
  finalize: (_input, row, mode) => {
    if (mode === 'create' && !row.preview_url) {
      throw badRequest('Upload an audio preview for the beat.')
    }
  },
  toDto: toAdminBeat,
}

const kitsResource: ResourceDefinition<KitInput, KitRow> = {
  table: 'kits',
  schema: kitInputSchema,
  slugFrom: (input) => input.title,
  explicitSlug: (input) => input.slug,
  toRow: (input) => ({
    title: input.title,
    description: input.description,
    category: input.category,
    price: input.price,
    sample_count: input.sampleCount ?? null,
    is_featured: input.isFeatured,
    is_published: input.isPublished,
  }),
  fileFields: [
    { name: 'cover', kind: 'image', visibility: 'public', folder: 'covers', label: 'cover image' },
    { name: 'download', kind: 'file', visibility: 'private', folder: 'kits', label: 'download file' },
  ],
  fileColumns: {
    cover: (file, folder) => ({ cover_url: publicFile(file, folder) }),
    // The size is measured on upload, not typed by hand.
    download: (file, folder) => ({ download_path: privateFile(file, folder), file_size_bytes: file.size }),
  },
  filePathColumns: ['cover_url', 'download_path'],
  toDto: toAdminKit,
}

const servicesResource: ResourceDefinition<ServiceInput, ServiceRow> = {
  table: 'services',
  schema: serviceInputSchema,
  slugFrom: (input) => input.name,
  explicitSlug: (input) => input.slug,
  toRow: (input) => ({
    name: input.name,
    description: input.description,
    price_from: input.priceFrom ?? null,
    price_unit: input.priceUnit,
    turnaround_days: input.turnaroundDays ?? null,
    features: input.features,
    is_published: input.isPublished,
    sort_order: input.sortOrder,
  }),
  fileFields: [],
  fileColumns: {},
  filePathColumns: [],
  toDto: toAdminService,
}

async function slugExists(db: Database, table: TableName, slug: string, excludeId?: string): Promise<boolean> {
  const { rows } = excludeId
    ? await db.query(`SELECT 1 FROM ${table} WHERE slug = $1 AND id <> $2`, [slug, excludeId])
    : await db.query(`SELECT 1 FROM ${table} WHERE slug = $1`, [slug])
  return rows.length > 0
}

/** Reads the submitted values: a JSON body, or the "data" field of a multipart form. */
function readInput(req: Request): unknown {
  if (!req.is('multipart/form-data')) return req.body
  const raw: unknown = (req.body as Record<string, unknown> | undefined)?.data
  if (typeof raw !== 'string') throw badRequest('Expected the form values in a JSON "data" field.')
  try {
    return JSON.parse(raw)
  } catch {
    throw badRequest('The "data" field is not valid JSON.')
  }
}

function fileValues<TInput, TRow>(req: Request, def: ResourceDefinition<TInput, TRow>): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const spec of def.fileFields) {
    const file = getUploadedFile(req, spec.name)
    const toColumns = def.fileColumns[spec.name]
    if (file && toColumns) Object.assign(values, toColumns(file, spec.folder))
  }
  return values
}

function createResourceRouter<TInput, TRow>(
  db: Database,
  dirs: UploadDirs,
  def: ResourceDefinition<TInput, TRow>,
): Router {
  const router = Router()
  const upload = createUploadMiddleware(dirs, def.fileFields)

  router.get('/', async (_req, res) => {
    const { rows } = await db.query<TRow>(`SELECT * FROM ${def.table} ORDER BY created_at DESC`)
    res.json(rows.map(def.toDto))
  })

  router.post('/', upload, async (req, res) => {
    const input = parse(def.schema, readInput(req))
    const row: Record<string, unknown> = { ...def.toRow(input), ...fileValues(req, def) }
    def.finalize?.(input, row, 'create')
    row.slug = await uniqueSlug(def.explicitSlug(input) ?? def.slugFrom(input), (candidate) =>
      slugExists(db, def.table, candidate),
    )

    const columns = Object.keys(row)
    const placeholders = columns.map((_, index) => `$${index + 1}`)
    const { rows } = await db.query<TRow>(
      `INSERT INTO ${def.table} (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
      Object.values(row),
    )
    res.status(201).json(def.toDto(rows[0]))
  })

  router.patch('/:id', upload, async (req, res) => {
    const { id } = parse(idParamSchema, req.params)
    const input = parse(def.schema, readInput(req))

    const existing = await db.query<TRow>(`SELECT * FROM ${def.table} WHERE id = $1`, [id])
    const before = existing.rows[0] as Record<string, unknown> | undefined
    if (!before) throw notFound()

    const row: Record<string, unknown> = { ...def.toRow(input), ...fileValues(req, def) }
    def.finalize?.(input, row, 'update')

    // The slug is part of the item's address, so it only changes when the
    // admin asks for it, never because the title was edited.
    const explicit = def.explicitSlug(input)
    if (explicit) {
      row.slug = await uniqueSlug(explicit, (candidate) => slugExists(db, def.table, candidate, id))
    }

    const columns = Object.keys(row)
    const assignments = columns.map((column, index) => `${column} = $${index + 1}`)
    const { rows } = await db.query<TRow>(
      `UPDATE ${def.table} SET ${assignments.join(', ')} WHERE id = $${columns.length + 1} RETURNING *`,
      [...Object.values(row), id],
    )

    // A replaced file leaves the old one behind unless it is removed.
    for (const column of def.filePathColumns) {
      const previous = before[column]
      const next = row[column]
      if (typeof previous === 'string' && next !== undefined && next !== previous) {
        await removeStoredFile(dirs, previous)
      }
    }

    res.json(def.toDto(rows[0]))
  })

  router.delete('/:id', async (req, res) => {
    const { id } = parse(idParamSchema, req.params)
    const { rows } = await db.query<TRow>(`DELETE FROM ${def.table} WHERE id = $1 RETURNING *`, [id])
    const deleted = rows[0] as Record<string, unknown> | undefined
    if (!deleted) throw notFound()

    for (const column of def.filePathColumns) {
      const stored = deleted[column]
      if (typeof stored === 'string') await removeStoredFile(dirs, stored)
    }
    res.status(204).end()
  })

  return router
}

const orderStatusFilter = orderStatusSchema.shape.status.optional()
const inquiryStatusFilter = inquiryUpdateSchema.shape.status.optional()

export function createAdminRouter(db: Database, dirs: UploadDirs, requireAuth: RequestHandler): Router {
  const router = Router()
  router.use(requireAuth)

  router.get('/stats', async (_req, res) => {
    const counts = await db.query<{
      beats: number
      kits: number
      services: number
      orders: number
      pending_orders: number
      revenue: string
      new_inquiries: number
    }>(
      `SELECT
         (SELECT count(*)::int FROM beats)                              AS beats,
         (SELECT count(*)::int FROM kits)                               AS kits,
         (SELECT count(*)::int FROM services)                           AS services,
         (SELECT count(*)::int FROM orders)                             AS orders,
         (SELECT count(*)::int FROM orders WHERE status = 'pending')    AS pending_orders,
         (SELECT coalesce(sum(total), 0)::text FROM orders WHERE status = 'paid') AS revenue,
         (SELECT count(*)::int FROM inquiries WHERE status = 'new')     AS new_inquiries`,
    )
    const recentOrders = await db.query<OrderRow>(
      'SELECT * FROM order_summary ORDER BY created_at DESC LIMIT 5',
    )
    const recentInquiries = await db.query<InquiryRow>(
      `SELECT i.id, i.service_id, s.name AS service_name, i.name, i.email, i.phone, i.budget,
              i.preferred_date::text AS preferred_date, i.message, i.status, i.admin_notes, i.created_at
         FROM inquiries i
         LEFT JOIN services s ON s.id = i.service_id
        ORDER BY i.created_at DESC LIMIT 5`,
    )

    const row = counts.rows[0]
    res.json({
      counts: {
        beats: row.beats,
        kits: row.kits,
        services: row.services,
        orders: row.orders,
        pendingOrders: row.pending_orders,
        revenue: toMoney(row.revenue) ?? 0,
        newInquiries: row.new_inquiries,
      },
      recentOrders: recentOrders.rows.map(toOrder),
      recentInquiries: recentInquiries.rows.map(toInquiry),
    })
  })

  router.use('/beats', createResourceRouter(db, dirs, beatsResource))
  router.use('/kits', createResourceRouter(db, dirs, kitsResource))
  router.use('/services', createResourceRouter(db, dirs, servicesResource))

  router.get('/orders', async (req, res) => {
    const status = parse(orderStatusFilter, req.query.status)
    const orders = await db.query<OrderRow>(
      `SELECT * FROM order_summary ${status ? 'WHERE status = $1' : ''} ORDER BY created_at DESC LIMIT 200`,
      status ? [status] : [],
    )

    const ids = orders.rows.map((order) => order.id)
    const itemsByOrder = new Map<string, ReturnType<typeof toOrderItem>[]>()
    if (ids.length > 0) {
      const items = await db.query<OrderItemRow & { order_id: string }>(
        `SELECT id, order_id, product_kind, product_title, unit_price, quantity, line_total
           FROM order_items WHERE order_id = ANY($1::uuid[]) ORDER BY created_at`,
        [ids],
      )
      for (const item of items.rows) {
        const list = itemsByOrder.get(item.order_id) ?? []
        list.push(toOrderItem(item))
        itemsByOrder.set(item.order_id, list)
      }
    }

    res.json(orders.rows.map((order) => ({ ...toOrder(order), items: itemsByOrder.get(order.id) ?? [] })))
  })

  router.patch('/orders/:id', async (req, res) => {
    const { id } = parse(idParamSchema, req.params)
    const { status } = parse(orderStatusSchema, req.body)
    const { rows } = await db.query<OrderRow>('UPDATE orders SET status = $2 WHERE id = $1 RETURNING *', [id, status])
    if (!rows[0]) throw notFound('Order not found.')
    res.json(toOrder(rows[0]))
  })

  router.get('/inquiries', async (req, res) => {
    const status = parse(inquiryStatusFilter, req.query.status)
    const { rows } = await db.query<InquiryRow>(
      `SELECT i.id, i.service_id, s.name AS service_name, i.name, i.email, i.phone, i.budget,
              i.preferred_date::text AS preferred_date, i.message, i.status, i.admin_notes, i.created_at
         FROM inquiries i
         LEFT JOIN services s ON s.id = i.service_id
         ${status ? 'WHERE i.status = $1' : ''}
        ORDER BY i.created_at DESC LIMIT 200`,
      status ? [status] : [],
    )
    res.json(rows.map(toInquiry))
  })

  router.patch('/inquiries/:id', async (req, res) => {
    const { id } = parse(idParamSchema, req.params)
    const input = parse(inquiryUpdateSchema, req.body)
    const { rows } = await db.query<InquiryRow>(
      `UPDATE inquiries SET status = $2, admin_notes = $3 WHERE id = $1
       RETURNING id, service_id, name, email, phone, budget, preferred_date::text AS preferred_date,
                 message, status, admin_notes, created_at`,
      [id, input.status, input.adminNotes ?? null],
    )
    if (!rows[0]) throw notFound('Inquiry not found.')
    res.json(toInquiry(rows[0]))
  })

  return router
}
