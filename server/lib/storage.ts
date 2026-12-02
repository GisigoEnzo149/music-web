import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { config } from './config.js'
import { PRIVATE_UPLOADS_DIR, PUBLIC_UPLOADS_DIR } from './paths.js'

/**
 * File storage on the local disk, with the same two buckets the site has
 * always used:
 *
 *   asap-public   uploads/public    artwork, previews, studio photos (served to everyone)
 *   asap-private  uploads/private   masters and kit archives (never served directly)
 *
 * Private files are reached only through short-lived signed links, which the
 * download endpoints hand out after checking the order.
 */

export const PUBLIC_BUCKET = 'asap-public'
export const PRIVATE_BUCKET = 'asap-private'

const BUCKET_DIRS: Record<string, string> = {
  [PUBLIC_BUCKET]: PUBLIC_UPLOADS_DIR,
  [PRIVATE_BUCKET]: PRIVATE_UPLOADS_DIR,
}

/** Public files are served by Express under this prefix. */
export const PUBLIC_URL_PREFIX = '/uploads'

/** How long a signed upload link stays valid. */
const UPLOAD_LINK_TTL_MS = 15 * 60 * 1000

// A folder and a file name each: letters, digits, dot, dash, underscore.
const SAFE_STORAGE_PATH = /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/

export function isSafeStoragePath(storagePath: unknown): storagePath is string {
  return (
    typeof storagePath === 'string' &&
    storagePath.length > 0 &&
    storagePath.length <= 200 &&
    !storagePath.includes('..') &&
    SAFE_STORAGE_PATH.test(storagePath)
  )
}

export function isKnownBucket(bucket: unknown): bucket is string {
  return typeof bucket === 'string' && bucket in BUCKET_DIRS
}

/** Absolute path of a file inside a bucket. Throws for anything that could escape the bucket. */
export function resolveBucketPath(bucket: string, storagePath: string): string {
  const root = BUCKET_DIRS[bucket]
  if (!root) throw new Error(`Unknown storage bucket: ${bucket}`)
  if (!isSafeStoragePath(storagePath)) throw new Error('Invalid storage path')
  const full = path.resolve(root, storagePath)
  if (!full.startsWith(root + path.sep)) throw new Error('Invalid storage path')
  return full
}

export function publicUrlFor(storagePath: string): string {
  return `${PUBLIC_URL_PREFIX}/${storagePath}`
}

export async function fileExists(bucket: string, storagePath: string): Promise<boolean> {
  try {
    const stats = await fsp.stat(resolveBucketPath(bucket, storagePath))
    return stats.isFile()
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// Signed links
// ---------------------------------------------------------------------------

/**
 * Links are signed with HMAC-SHA256. Without STORAGE_SIGNING_KEY a random key
 * is used for the life of the process, which is fine because every link is
 * short-lived and issued moments before it is used.
 */
const signingKey = config.storageSigningKey ?? randomBytes(32).toString('hex')

export interface UploadGrant {
  kind: 'upload'
  bucket: string
  path: string
  /** Largest accepted upload in bytes. 0 means no limit beyond the server's own. */
  maxBytes: number
  expiresAt: number
}

export interface DownloadGrant {
  kind: 'download'
  bucket: string
  path: string
  filename: string
  expiresAt: number
}

type Grant = UploadGrant | DownloadGrant

function sign(grant: Grant): string {
  const payload = Buffer.from(JSON.stringify(grant)).toString('base64url')
  const signature = createHmac('sha256', signingKey).update(payload).digest('base64url')
  return `${payload}.${signature}`
}

function verify(token: unknown, kind: Grant['kind']): Grant | null {
  if (typeof token !== 'string') return null
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null

  const expected = createHmac('sha256', signingKey).update(payload).digest()
  const actual = Buffer.from(signature, 'base64url')
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null

  try {
    const grant = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Grant
    if (grant.kind !== kind) return null
    if (!isKnownBucket(grant.bucket) || !isSafeStoragePath(grant.path)) return null
    if (typeof grant.expiresAt !== 'number' || grant.expiresAt <= Date.now()) return null
    return grant
  } catch {
    return null
  }
}

export function verifyUploadGrant(token: unknown): UploadGrant | null {
  return verify(token, 'upload') as UploadGrant | null
}

export function verifyDownloadGrant(token: unknown): DownloadGrant | null {
  return verify(token, 'download') as DownloadGrant | null
}

// ---------------------------------------------------------------------------
// The storage API used by the handlers
// ---------------------------------------------------------------------------

interface StorageResult<T> {
  data: T | null
  error: Error | null
}

function failure(error: unknown): { data: null; error: Error } {
  return { data: null, error: error instanceof Error ? error : new Error(String(error)) }
}

function attachmentName(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '')
  return cleaned || 'download'
}

export const storage = {
  from(bucket: string) {
    return {
      /** A short-lived link the browser can PUT a file to. */
      async createSignedUploadUrl(
        storagePath: string,
        options: { maxBytes?: number } = {},
      ): Promise<StorageResult<{ signedUrl: string; token: string }>> {
        try {
          resolveBucketPath(bucket, storagePath) // rejects an unsafe path
          const token = sign({
            kind: 'upload',
            bucket,
            path: storagePath,
            maxBytes: options.maxBytes ?? 0,
            expiresAt: Date.now() + UPLOAD_LINK_TTL_MS,
          })
          return { data: { signedUrl: `/api/storage/upload/${token}`, token }, error: null }
        } catch (error) {
          return failure(error)
        }
      },

      /** Where a public file can be reached. Private buckets have no public address. */
      getPublicUrl(storagePath: string): { data: { publicUrl: string | null } } {
        return { data: { publicUrl: bucket === PUBLIC_BUCKET ? publicUrlFor(storagePath) : null } }
      },

      /** Writes a file in one go. Used for small uploads sent as base64. */
      async upload(
        storagePath: string,
        contents: Buffer,
        _options: { contentType?: string; upsert?: boolean } = {},
      ): Promise<StorageResult<{ path: string }>> {
        try {
          const target = resolveBucketPath(bucket, storagePath)
          await fsp.mkdir(path.dirname(target), { recursive: true })
          await fsp.writeFile(target, contents)
          return { data: { path: storagePath }, error: null }
        } catch (error) {
          return failure(error)
        }
      },

      /** A short-lived link that downloads a private file as an attachment. */
      async createSignedUrl(
        storagePath: string,
        expiresInSeconds: number,
        options: { download?: boolean | string } = {},
      ): Promise<StorageResult<{ signedUrl: string }>> {
        try {
          resolveBucketPath(bucket, storagePath) // rejects an unsafe path
          const requested = options.download === true ? path.basename(storagePath) : options.download
          const token = sign({
            kind: 'download',
            bucket,
            path: storagePath,
            filename: attachmentName(typeof requested === 'string' ? requested : path.basename(storagePath)),
            expiresAt: Date.now() + Math.max(1, expiresInSeconds) * 1000,
          })
          return { data: { signedUrl: `/api/storage/object/${token}` }, error: null }
        } catch (error) {
          return failure(error)
        }
      },

      /** Deletes files. A file that is already gone is not an error. */
      async remove(storagePaths: string[]): Promise<StorageResult<string[]>> {
        try {
          for (const storagePath of storagePaths) {
            await fsp.rm(resolveBucketPath(bucket, storagePath), { force: true })
          }
          return { data: storagePaths, error: null }
        } catch (error) {
          return failure(error)
        }
      },
    }
  },
}

/** Counts the bytes flowing through it and stops the upload when it is too large. */
class CountingStream extends Transform {
  constructor(private readonly onBytes: (size: number) => void) {
    super()
  }

  override _transform(
    chunk: Buffer,
    _encoding: BufferEncoding,
    done: (error?: Error | null, data?: Buffer) => void,
  ): void {
    try {
      this.onBytes(chunk.length)
      done(null, chunk)
    } catch (error) {
      done(error as Error)
    }
  }
}

export class UploadTooLarge extends Error {
  constructor(readonly limit: number) {
    super(`The file is larger than the ${Math.round(limit / (1024 * 1024))} MB limit.`)
    this.name = 'UploadTooLarge'
  }
}

/**
 * Streams an upload to its place in a bucket. The body is never held in
 * memory, so a 500 MB kit archive uses no more memory than a small image.
 * The file is written under a temporary name and moved into place only when
 * the whole upload has arrived.
 */
export async function writeUpload(
  grant: UploadGrant,
  source: NodeJS.ReadableStream,
): Promise<{ bytes: number }> {
  const target = resolveBucketPath(grant.bucket, grant.path)
  await fsp.mkdir(path.dirname(target), { recursive: true })
  const temporary = `${target}.part-${randomBytes(6).toString('hex')}`
  let bytes = 0

  const counter = new CountingStream((size) => {
    bytes += size
    if (grant.maxBytes > 0 && bytes > grant.maxBytes) throw new UploadTooLarge(grant.maxBytes)
  })

  try {
    await pipeline(source, counter, fs.createWriteStream(temporary))
    await fsp.rename(temporary, target)
    return { bytes }
  } catch (error) {
    await fsp.rm(temporary, { force: true }).catch(() => undefined)
    throw error
  }
}
