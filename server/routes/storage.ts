import { createReadStream, statSync } from 'node:fs'
import { Router } from 'express'
import {
  resolveBucketPath,
  verifyDownloadGrant,
  verifyUploadGrant,
  writeUpload,
  UploadTooLarge,
} from '../lib/storage.js'

/**
 * The two ends of a signed link.
 *
 *   PUT /api/storage/upload/<grant>   the browser's upload, written to the bucket
 *   GET /api/storage/object/<grant>   a private file, sent as an attachment
 *
 * These two routes stream straight from the request to disk and back, so they
 * use Node's own request and response objects rather than the JSON helpers the
 * rest of the API uses. The grants carry their own expiry and are checked
 * before anything is read or written; the tokens come from admin-upload
 * (uploads) and download (purchases).
 */

function attachmentDisposition(filename: string): string {
  // Keep an ASCII form for older clients and add the UTF-8 form for the rest.
  const ascii = filename.replace(/[^\x20-\x7e]+/g, '_').replace(/["\\]/g, '_') || 'download'
  const encoded = encodeURIComponent(filename || 'download')
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`
}

function contentTypeFor(storagePath: string): string {
  const ext = storagePath.split('.').pop()?.toLowerCase() || ''
  const types: Record<string, string> = {
    wav: 'audio/wav',
    mp3: 'audio/mpeg',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    flac: 'audio/flac',
    aiff: 'audio/aiff',
    zip: 'application/zip',
    mid: 'audio/midi',
    midi: 'audio/midi',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    mp4: 'video/mp4',
    webm: 'video/webm',
  }
  return types[ext] || 'application/octet-stream'
}

export function createStorageRouter(): Router {
  const router = Router()

  // The browser PUTs the raw file body here, which keeps large masters and
  // kit archives out of any JSON request.
  router.put('/upload/:token', (req, res) => {
    const grant = verifyUploadGrant(req.params.token)
    if (!grant) {
      res.status(403).json({ error: 'This upload link is missing, invalid, or has expired.' })
      return
    }

    writeUpload(grant, req)
      .then(({ bytes }) => {
        if (!res.headersSent) res.status(200).json({ ok: true, path: grant.path, size_bytes: bytes })
      })
      .catch((error: unknown) => {
        if (error instanceof UploadTooLarge) {
          res.status(413).json({ error: error.message })
          return
        }
        console.error('Storage upload error:', error)
        if (!res.headersSent) res.status(500).json({ error: 'The upload could not be stored.' })
      })
  })

  // A private file, released only to whoever holds a valid, unexpired grant.
  router.get('/object/:token', (req, res) => {
    const grant = verifyDownloadGrant(req.params.token)
    if (!grant) {
      res.status(410).json({ error: 'This download link is invalid or has expired.' })
      return
    }

    let size: number
    try {
      // resolveBucketPath also rejects any path that could leave the bucket.
      const stats = statSync(resolveBucketPath(grant.bucket, grant.path))
      if (!stats.isFile()) throw new Error('not a file')
      size = stats.size
    } catch {
      res.status(404).json({ error: 'This file is no longer available.' })
      return
    }

    res.setHeader('Content-Type', contentTypeFor(grant.path))
    res.setHeader('Content-Length', String(size))
    res.setHeader('Content-Disposition', attachmentDisposition(grant.filename))
    res.setHeader('Cache-Control', 'private, no-store')

    const stream = createReadStream(resolveBucketPath(grant.bucket, grant.path))
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end()
      else res.end()
    })
    stream.pipe(res)
  })

  return router
}
