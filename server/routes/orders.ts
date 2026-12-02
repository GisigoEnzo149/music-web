import { access } from 'node:fs/promises'
import path from 'node:path'
import { Router } from 'express'
import type { Database } from '../../lib/db.js'
import { HttpError, notFound } from '../../lib/errors.js'
import { generateOrderNumber } from '../../lib/order-number.js'
import { slugify } from '../../lib/slug.js'
import {
  toIso,
  toMoney,
  toOrder,
  toOrderItem,
  type OrderItemRow,
  type OrderRow,
  type OrderStatus,
  type ProductKind,
} from '../dto.js'
import { createLimiter } from '../rate-limit.js'
import { resolveStoredPath, type UploadDirs } from '../uploads.js'
import { downloadInputSchema, orderInputSchema, orderLookupSchema, parse } from '../validation.js'

interface CartItem {
  kind: ProductKind
  id: string
}

interface ProductRow {
  id: string
  title: string
  price: string
}

const roundToCents = (amount: number) => Math.round(amount * 100) / 100

async function createOrder(
  db: Database,
  customer: { name: string; email: string; message?: string },
  items: CartItem[],
) {
  return db.transaction(async (tx) => {
    const beatIds = items.filter((item) => item.kind === 'beat').map((item) => item.id)
    const kitIds = items.filter((item) => item.kind === 'kit').map((item) => item.id)

    const beats = beatIds.length
      ? (
          await tx.query<ProductRow>(
            'SELECT id, title, price FROM beats WHERE is_published AND id = ANY($1::uuid[])',
            [beatIds],
          )
        ).rows
      : []
    const kits = kitIds.length
      ? (
          await tx.query<ProductRow>(
            'SELECT id, title, price FROM kits WHERE is_published AND id = ANY($1::uuid[])',
            [kitIds],
          )
        ).rows
      : []

    const beatsById = new Map(beats.map((row) => [row.id, row]))
    const kitsById = new Map(kits.map((row) => [row.id, row]))

    // Prices come from the database, never from the browser.
    const lines = items.map((item) => {
      const product = item.kind === 'beat' ? beatsById.get(item.id) : kitsById.get(item.id)
      if (!product) {
        throw new HttpError(400, 'product_unavailable', 'An item in your cart is no longer available.')
      }
      return { kind: item.kind, id: item.id, title: product.title, price: Number(product.price) }
    })

    const total = roundToCents(lines.reduce((sum, line) => sum + line.price, 0))

    const { rows } = await tx.query<OrderRow>(
      `INSERT INTO orders (order_number, customer_name, customer_email, customer_message, subtotal, total)
       VALUES ($1, $2, $3, $4, $5, $5)
       RETURNING id, order_number, status, total, created_at`,
      [generateOrderNumber(), customer.name, customer.email, customer.message ?? null, total],
    )
    const order = rows[0]

    for (const line of lines) {
      await tx.query(
        `INSERT INTO order_items (order_id, product_kind, beat_id, kit_id, product_title, unit_price)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          order.id,
          line.kind,
          line.kind === 'beat' ? line.id : null,
          line.kind === 'kit' ? line.id : null,
          line.title,
          line.price,
        ],
      )
    }

    return {
      orderNumber: order.order_number,
      status: order.status,
      total: toMoney(order.total) ?? total,
      currency: 'USD',
      createdAt: toIso(order.created_at),
    }
  })
}

export function createOrdersRouter(db: Database, dirs: UploadDirs): Router {
  const router = Router()

  const orderLimiter = createLimiter({
    windowMs: 10 * 60 * 1000,
    limit: 20,
    message: 'Too many orders from this address. Wait a few minutes and try again.',
  })
  const lookupLimiter = createLimiter({
    windowMs: 10 * 60 * 1000,
    limit: 30,
    message: 'Too many lookups. Wait a few minutes and try again.',
  })

  /** Places an order. No payment is taken here; the order starts as "pending". */
  router.post('/', orderLimiter, async (req, res) => {
    const input = parse(orderInputSchema, req.body)

    // Digital goods are bought once: drop duplicates instead of charging twice.
    const seen = new Set<string>()
    const items = input.items.filter((item) => {
      const key = `${item.kind}:${item.id}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    // The order number is random; a clash is possible but vanishingly rare.
    let result: Awaited<ReturnType<typeof createOrder>> | undefined
    for (let attempt = 0; attempt < 3 && !result; attempt++) {
      try {
        result = await createOrder(db, { name: input.customerName, email: input.customerEmail, message: input.customerMessage }, items)
      } catch (error) {
        const pg = error as { code?: string; constraint?: string }
        const numberClash = pg.code === '23505' && pg.constraint === 'orders_order_number_key'
        if (!numberClash) throw error
      }
    }
    if (!result) throw new HttpError(500, 'order_failed', 'Could not create the order. Please try again.')

    res.status(201).json(result)
  })

  /** Looks an order up with the reference and the email used at checkout. */
  router.post('/lookup', lookupLimiter, async (req, res) => {
    const input = parse(orderLookupSchema, req.body)
    const { rows } = await db.query<OrderRow>(
      `SELECT id, order_number, customer_name, customer_email, customer_message, subtotal, total, currency, status, paid_at, created_at
         FROM orders WHERE order_number = $1 AND customer_email = $2`,
      [input.orderNumber, input.email],
    )
    const order = rows[0]
    if (!order) throw notFound('No order matches that number and email.')

    const items = await db.query<OrderItemRow>(
      `SELECT oi.id, oi.product_kind, oi.product_title, oi.unit_price, oi.quantity, oi.line_total,
              (b.download_path IS NOT NULL OR k.download_path IS NOT NULL) AS has_download
         FROM order_items oi
         LEFT JOIN beats b ON b.id = oi.beat_id
         LEFT JOIN kits  k ON k.id = oi.kit_id
        WHERE oi.order_id = $1
        ORDER BY oi.created_at, oi.product_title`,
      [order.id],
    )

    res.json({ order: toOrder(order), items: items.rows.map(toOrderItem) })
  })

  /** Streams the purchased file. Only works once the order is marked as paid. */
  router.post('/:orderNumber/items/:itemId/download', lookupLimiter, async (req, res) => {
    const { email } = parse(downloadInputSchema, req.body)
    const orderNumber = String(req.params.orderNumber).toUpperCase()
    const itemId = String(req.params.itemId)

    const { rows } = await db.query<{
      status: OrderStatus
      customer_email: string
      product_title: string
      file_path: string | null
    }>(
      `SELECT o.status, o.customer_email, oi.product_title,
              coalesce(b.download_path, k.download_path) AS file_path
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         LEFT JOIN beats b ON b.id = oi.beat_id
         LEFT JOIN kits  k ON k.id = oi.kit_id
        WHERE o.order_number = $1 AND oi.id = $2`,
      [orderNumber, itemId],
    )
    const row = rows[0]
    if (!row || row.customer_email !== email) throw notFound('No order matches that number and email.')
    if (row.status !== 'paid') {
      throw new HttpError(409, 'order_not_paid', 'Downloads unlock once payment is confirmed.')
    }
    if (!row.file_path) throw notFound('That file is no longer available.')

    const absolute = resolveStoredPath(dirs, row.file_path)
    if (!absolute) throw notFound('That file is no longer available.')
    try {
      await access(absolute)
    } catch {
      throw notFound('That file is no longer available.')
    }

    const extension = path.extname(absolute)
    res.download(absolute, `${slugify(row.product_title)}${extension}`)
  })

  return router
}
