import { db, withTransaction } from '../lib/client.js'
import { storage } from '../lib/storage.js'
import type { ApiRequest, ApiResponse } from './context.js'
import { setCors, verifyAdminRequest } from './helpers.js'

/**
 * Releasing purchased files.
 *
 *   GET ?token=<download token>       the customer's link: a short-lived redirect
 *   GET ?admin_media_id=<media id>    the administrator's link: { url, filename }
 *
 * A token only works while its payment is Successful, it has not expired, has
 * not been revoked, and has downloads left. Each use is counted before the
 * link is issued, so a shared link runs out at the same limit as a private one.
 */

/** How long the redirect target itself stays usable. */
const SIGNED_LINK_SECONDS = 120

export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })

  try {
    const { token, admin_media_id } = req.query || {}

    // The administrator can fetch any file in the library.
    if (admin_media_id) {
      const auth = await verifyAdminRequest(req, { allowPasswordChangeRequired: true })
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error, code: auth.code })

      const { data: media } = await db
        .from('media_files')
        .select('*')
        .eq('id', Number(admin_media_id))
        .maybeSingle()
      if (!media) return res.status(404).json({ error: 'Media file not found.' })

      if (media.is_private) {
        const { data: signed, error } = await storage
          .from(media.storage_bucket)
          .createSignedUrl(media.storage_path, SIGNED_LINK_SECONDS, { download: media.filename })
        if (error || !signed) {
          return res.status(500).json({ error: error?.message || 'Could not create download link.' })
        }
        return res.status(200).json({ url: signed.signedUrl, filename: media.filename })
      }

      return res.status(200).json({ url: media.public_url, filename: media.filename })
    }

    if (!token) {
      return res.status(400).json({ error: 'Missing or invalid token' })
    }

    // Read, check and count the use in one transaction so two downloads at the
    // same moment cannot both slip past the limit.
    type Outcome = { status: number; body: unknown }
    const outcome: Outcome = await withTransaction(async (txDb) => {
      const { data: downloadToken } = await txDb
        .from('download_tokens')
        .select('*')
        .eq('token', String(token))
        .forUpdate()
        .maybeSingle()

      if (!downloadToken) return { status: 403, body: { error: 'Invalid or missing authorization token' } }
      if (downloadToken.is_revoked) return { status: 403, body: { error: 'Invalid or missing authorization token' } }
      if (new Date(downloadToken.expires_at).getTime() <= Date.now()) {
        return { status: 410, body: { error: 'Download link has expired' } }
      }
      if ((downloadToken.download_count || 0) >= downloadToken.max_downloads) {
        return {
          status: 429,
          body: { error: 'Maximum download attempts reached for this license.' },
        }
      }

      // The order must still be paid; an unverified payment never releases files.
      const { data: order } = await txDb.from('orders').select('payment_status').eq('id', downloadToken.order_id).single()
      if (!order || order.payment_status !== 'Successful') {
        return { status: 403, body: { error: 'Invalid or missing authorization token' } }
      }

      await txDb
        .from('download_tokens')
        .update({ download_count: (downloadToken.download_count || 0) + 1 })
        .eq('id', downloadToken.id)

      return { status: 200, body: downloadToken }
    })

    if (outcome.status !== 200) return res.status(outcome.status).json(outcome.body)
    const downloadToken = outcome.body as {
      storage_bucket: string
      storage_path: string
      file_label: string
    }

    // The actual file is served by a signed link valid for two minutes.
    const { data: signed, error } = await storage
      .from(downloadToken.storage_bucket)
      .createSignedUrl(downloadToken.storage_path, SIGNED_LINK_SECONDS, { download: downloadToken.file_label })
    if (error || !signed) {
      return res.status(500).json({ error: error?.message || 'Could not create download link.' })
    }

    return res.redirect(302, signed.signedUrl)
  } catch (error) {
    console.error('Download API error:', error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Download failed.' })
  }
}
