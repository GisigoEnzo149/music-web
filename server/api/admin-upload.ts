import fsp from 'node:fs/promises'
import path from 'node:path'
import { db } from '../lib/client.js'
import {
  PUBLIC_BUCKET,
  PRIVATE_BUCKET,
  isSafeStoragePath,
  publicUrlFor,
  resolveBucketPath,
  storage,
} from '../lib/storage.js'
import type { ApiRequest, ApiResponse } from './context.js'
import { getClientIp, logAdminActivity, setCors, slugify, verifyAdminRequest } from './helpers.js'

/**
 * The media library behind the administration screens.
 *
 *   GET    ?category=&visibility=         media records
 *   POST   { action: 'create_upload_url' } short-lived link the browser PUTs to
 *   POST   { action: 'confirm_upload' }    registers a finished upload
 *   POST   { action: 'direct_base64' }     small files sent in the request
 *   DELETE { id }                         removes an unlinked file
 *
 * Every category has a size limit and an allowed set of formats. Private
 * categories (beat masters, kit archives) are stored in the private bucket
 * and have no public address at all.
 */

interface CategoryRule {
  bucket: string
  isPrivate: boolean
  maxBytes: number
  allowedExt: string[]
}

const MEGABYTE = 1024 * 1024

const CATEGORY_RULES: Record<string, CategoryRule> = {
  artwork: {
    bucket: PUBLIC_BUCKET,
    isPrivate: false,
    maxBytes: 15 * MEGABYTE,
    allowedExt: ['jpg', 'jpeg', 'png', 'webp'],
  },
  studio_photo: {
    bucket: PUBLIC_BUCKET,
    isPrivate: false,
    maxBytes: 20 * MEGABYTE,
    allowedExt: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm'],
  },
  site_image: {
    bucket: PUBLIC_BUCKET,
    isPrivate: false,
    maxBytes: 15 * MEGABYTE,
    allowedExt: ['jpg', 'jpeg', 'png', 'webp'],
  },
  beat_preview: {
    bucket: PUBLIC_BUCKET,
    isPrivate: false,
    maxBytes: 40 * MEGABYTE,
    allowedExt: ['mp3', 'wav', 'ogg', 'm4a'],
  },
  kit_demo: {
    bucket: PUBLIC_BUCKET,
    isPrivate: false,
    maxBytes: 40 * MEGABYTE,
    allowedExt: ['mp3', 'wav', 'ogg', 'm4a'],
  },
  beat_master: {
    bucket: PRIVATE_BUCKET,
    isPrivate: true,
    maxBytes: 250 * MEGABYTE,
    allowedExt: ['wav', 'mp3', 'zip', 'flac', 'aiff'],
  },
  kit_archive: {
    bucket: PRIVATE_BUCKET,
    isPrivate: true,
    maxBytes: 500 * MEGABYTE,
    allowedExt: ['zip', 'wav', 'mp3', 'mid', 'midi', 'fxp', 'fst'],
  },
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()

  const auth = await verifyAdminRequest(req)
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error, code: auth.code })

  try {
    if (req.method === 'GET') {
      const { category, visibility } = req.query || {}
      let query = db.from('media_files').select('*').order('created_at', { ascending: false })
      if (category && category !== 'all') query = query.eq('media_category', category)
      if (visibility === 'private') query = query.eq('is_private', true)
      if (visibility === 'public') query = query.eq('is_private', false)

      const { data, error } = await query
      if (error) throw error
      return res.status(200).json(data || [])
    }

    if (req.method === 'POST') {
      const {
        action = 'create_upload_url',
        filename,
        mime_type = 'application/octet-stream',
        size_bytes = 0,
        media_category = 'artwork',
        associated_type = null,
        associated_id = null,
        associated_title = null,
        file_base64 = null,
      } = req.body || {}

      const rule = CATEGORY_RULES[media_category]
      if (!rule) {
        return res.status(400).json({ error: `Unsupported media category: ${media_category}` })
      }
      if (!filename) {
        return res.status(400).json({ error: 'Filename is required.' })
      }

      const parts = String(filename).split('.')
      const ext = parts.length > 1 ? parts.pop()!.toLowerCase() : ''
      if (!rule.allowedExt.includes(ext)) {
        return res.status(400).json({
          error: `Unsupported file format (.${ext}). Allowed formats: ${rule.allowedExt.join(', ').toUpperCase()}`,
        })
      }
      if (Number(size_bytes) > rule.maxBytes) {
        return res.status(400).json({
          error: `File exceeds maximum allowed size (${Math.round(rule.maxBytes / MEGABYTE)} MB).`,
        })
      }

      const baseSlug = slugify(parts.join('.'))
      const storagePath = `${media_category}/${Date.now()}-${baseSlug}.${ext}`

      // Step 1: a short-lived link the browser uploads the file to directly,
      // which keeps large masters and archives out of the request body.
      if (action === 'create_upload_url') {
        const { data: signed, error: signError } = await storage
          .from(rule.bucket)
          .createSignedUploadUrl(storagePath, { maxBytes: rule.maxBytes })
        if (signError || !signed) {
          return res.status(500).json({ error: signError?.message || 'Could not create upload link.' })
        }

        const publicUrl = rule.isPrivate ? null : publicUrlFor(storagePath)

        return res.status(200).json({
          signed_url: signed.signedUrl,
          token: signed.token,
          storage_bucket: rule.bucket,
          storage_path: storagePath,
          is_private: rule.isPrivate,
          public_url: publicUrl,
        })
      }

      // Step 2: register the finished upload.
      if (action === 'confirm_upload') {
        const confirmedPath = req.body?.storage_path
        if (!confirmedPath || !isSafeStoragePath(confirmedPath)) {
          return res.status(400).json({ error: 'Missing storage_path to confirm.' })
        }
        if (path.extname(confirmedPath).toLowerCase() !== `.${ext}`) {
          return res.status(400).json({ error: 'storage_path does not match the filename.' })
        }

        // The size on disk is what counts, not the number the browser reported.
        let actualSize = 0
        try {
          const stats = await fsp.stat(resolveBucketPath(rule.bucket, confirmedPath))
          if (!stats.isFile()) throw new Error('not a file')
          actualSize = stats.size
        } catch {
          return res.status(400).json({ error: 'The uploaded file could not be found. Please upload it again.' })
        }
        if (actualSize > rule.maxBytes) {
          await storage.from(rule.bucket).remove([confirmedPath])
          return res.status(400).json({
            error: `File exceeds maximum allowed size (${Math.round(rule.maxBytes / MEGABYTE)} MB).`,
          })
        }

        const publicUrl = rule.isPrivate ? null : publicUrlFor(confirmedPath)
        const { data: mediaRow, error: insertError } = await db
          .from('media_files')
          .insert({
            filename: String(filename),
            storage_bucket: rule.bucket,
            storage_path: confirmedPath,
            public_url: publicUrl,
            media_category,
            mime_type,
            size_bytes: actualSize,
            is_private: rule.isPrivate,
            associated_type,
            associated_id: associated_id ? Number(associated_id) : null,
            associated_title,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single()
        if (insertError) throw insertError

        await logAdminActivity(
          {
            username: auth.admin.username,
            action: `Uploaded ${rule.isPrivate ? 'private' : 'public'} file: ${filename}`,
            entityType: 'media',
            entityId: mediaRow.id,
            details: `${media_category} (${Math.round(actualSize / 1024)} KB)`,
            ip: getClientIp(req),
          },
          db,
        )

        return res.status(201).json(mediaRow)
      }

      // Small files can skip the two-step flow and arrive in the request itself.
      if (action === 'direct_base64' && file_base64) {
        const buffer = Buffer.from(String(file_base64), 'base64')
        if (buffer.length === 0) {
          return res.status(400).json({ error: 'The file could not be decoded.' })
        }
        if (buffer.length > rule.maxBytes) {
          return res.status(400).json({
            error: `File exceeds maximum allowed size (${Math.round(rule.maxBytes / MEGABYTE)} MB).`,
          })
        }

        const { data: uploaded, error: uploadError } = await storage
          .from(rule.bucket)
          .upload(storagePath, buffer, { contentType: mime_type, upsert: true })
        if (uploadError || !uploaded) {
          return res.status(500).json({ error: uploadError?.message || 'Upload failed.' })
        }

        const publicUrl = rule.isPrivate ? null : publicUrlFor(storagePath)
        const { data: mediaRow, error: insertError } = await db
          .from('media_files')
          .insert({
            filename: String(filename),
            storage_bucket: rule.bucket,
            storage_path: storagePath,
            public_url: publicUrl,
            media_category,
            mime_type,
            size_bytes: buffer.length,
            is_private: rule.isPrivate,
            associated_type,
            associated_id: associated_id ? Number(associated_id) : null,
            associated_title,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single()
        if (insertError) throw insertError

        await logAdminActivity(
          {
            username: auth.admin.username,
            action: `Uploaded ${rule.isPrivate ? 'private' : 'public'} file: ${filename}`,
            entityType: 'media',
            entityId: mediaRow.id,
            details: `${media_category} (${Math.round(buffer.length / 1024)} KB)`,
            ip: getClientIp(req),
          },
          db,
        )

        return res.status(201).json(mediaRow)
      }

      return res.status(400).json({ error: 'Invalid upload action.' })
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {}
      if (!id) return res.status(400).json({ error: 'Media ID is required.' })

      const { data: media } = await db.from('media_files').select('*').eq('id', Number(id)).maybeSingle()
      if (!media) return res.status(404).json({ error: 'Media record not found.' })

      // A file a product still points at cannot be deleted from under it.
      if (media.associated_id) {
        return res.status(409).json({
          error: `Unsafe deletion blocked: "${media.filename}" is associated with ${media.associated_type || 'product'} "${media.associated_title || `#${media.associated_id}`}". Detach it from the product first.`,
        })
      }

      const { data: activeTokens } = await db
        .from('download_tokens')
        .select('id')
        .eq('storage_path', media.storage_path)
        .limit(1)
      if (activeTokens && activeTokens.length > 0) {
        return res.status(409).json({
          error: 'Unsafe deletion blocked: This private file is referenced by historical customer orders.',
        })
      }

      await storage.from(media.storage_bucket).remove([media.storage_path])
      await db.from('media_files').delete().eq('id', media.id)

      await logAdminActivity(
        { username: auth.admin.username, action: `Deleted media file ${media.filename}`, entityType: 'media', entityId: media.id, ip: getClientIp(req) },
        db,
      )

      return res.status(200).json({ ok: true })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (error) {
    console.error('Admin upload API error:', error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Upload operation failed.' })
  }
}
