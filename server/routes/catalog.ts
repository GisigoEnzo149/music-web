import { Router } from 'express'
import type { Database } from '../../lib/db.js'
import { notFound } from '../../lib/errors.js'
import {
  toPublicBeat,
  toPublicKit,
  toPublicService,
  type BeatRow,
  type KitRow,
  type ServiceRow,
} from '../dto.js'
import { beatQuerySchema, kitQuerySchema, parse } from '../validation.js'

/** Only these sort orders exist; the value is never built from user input. */
const BEAT_SORTS: Record<string, string> = {
  newest: 'created_at DESC',
  price_asc: 'price ASC, created_at DESC',
  price_desc: 'price DESC, created_at DESC',
  bpm_asc: 'bpm ASC, created_at DESC',
  bpm_desc: 'bpm DESC, created_at DESC',
  title: 'title ASC',
}

/** Public, read-only endpoints for the storefront. */
export function createCatalogRouter(db: Database): Router {
  const router = Router()

  router.get('/beats/genres', async (_req, res) => {
    const { rows } = await db.query<{ genre: string }>(
      'SELECT DISTINCT genre FROM beats WHERE is_published ORDER BY genre',
    )
    res.json(rows.map((row) => row.genre))
  })

  router.get('/beats', async (req, res) => {
    const query = parse(beatQuerySchema, req.query)
    const conditions = ['is_published = true']
    const params: unknown[] = []

    if (query.genre) {
      params.push(query.genre)
      conditions.push(`genre = $${params.length}`)
    }
    if (query.minBpm !== undefined) {
      params.push(query.minBpm)
      conditions.push(`bpm >= $${params.length}`)
    }
    if (query.maxBpm !== undefined) {
      params.push(query.maxBpm)
      conditions.push(`bpm <= $${params.length}`)
    }
    if (query.featured) {
      params.push(query.featured === 'true')
      conditions.push(`is_featured = $${params.length}`)
    }
    if (query.search) {
      params.push(`%${query.search}%`)
      conditions.push(
        `(title ILIKE $${params.length} OR genre ILIKE $${params.length} OR description ILIKE $${params.length})`,
      )
    }

    params.push(query.limit)
    const { rows } = await db.query<BeatRow>(
      `SELECT * FROM beats
        WHERE ${conditions.join(' AND ')}
        ORDER BY ${BEAT_SORTS[query.sort]}
        LIMIT $${params.length}`,
      params,
    )
    res.json(rows.map(toPublicBeat))
  })

  router.get('/beats/:slug', async (req, res) => {
    const { rows } = await db.query<BeatRow>('SELECT * FROM beats WHERE slug = $1 AND is_published', [
      req.params.slug,
    ])
    if (!rows[0]) throw notFound('That beat is not available.')
    res.json(toPublicBeat(rows[0]))
  })

  router.get('/kits', async (req, res) => {
    const query = parse(kitQuerySchema, req.query)
    const conditions = ['is_published = true']
    const params: unknown[] = []

    if (query.category) {
      params.push(query.category)
      conditions.push(`category = $${params.length}`)
    }
    if (query.search) {
      params.push(`%${query.search}%`)
      conditions.push(
        `(title ILIKE $${params.length} OR category ILIKE $${params.length} OR description ILIKE $${params.length})`,
      )
    }

    const { rows } = await db.query<KitRow>(
      `SELECT * FROM kits WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`,
      params,
    )
    res.json(rows.map(toPublicKit))
  })

  router.get('/kits/:slug', async (req, res) => {
    const { rows } = await db.query<KitRow>('SELECT * FROM kits WHERE slug = $1 AND is_published', [
      req.params.slug,
    ])
    if (!rows[0]) throw notFound('That sound kit is not available.')
    res.json(toPublicKit(rows[0]))
  })

  router.get('/services', async (_req, res) => {
    const { rows } = await db.query<ServiceRow>(
      'SELECT * FROM services WHERE is_published ORDER BY sort_order, name',
    )
    res.json(rows.map(toPublicService))
  })

  return router
}
