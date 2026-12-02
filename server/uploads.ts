import { randomUUID } from 'node:crypto'
import { mkdir, unlink } from 'node:fs/promises'
import path from 'node:path'
import multer from 'multer'
import type { Request, RequestHandler } from 'express'
import { HttpError } from '../lib/errors.js'
import { logger } from '../lib/logger.js'

export type FileKind = 'audio' | 'image' | 'file'
export type Visibility = 'public' | 'private'

export interface UploadDirs {
  /** Served to everyone at /uploads/... (previews and cover art). */
  publicDir: string
  /** Never served directly; released only through the order download route. */
  privateDir: string
}

export interface FileFieldSpec {
  /** Name of the multipart form field. */
  name: string
  kind: FileKind
  visibility: Visibility
  /** Sub-folder inside the public or private directory. */
  folder: string
  /** Used in error messages, e.g. "audio preview". */
  label: string
}

/** Public files are stored in the database with this prefix. */
export const PUBLIC_PREFIX = '/uploads/'

const MB = 1024 * 1024
const MAX_BYTES: Record<FileKind, number> = {
  audio: 60 * MB,
  image: 5 * MB,
  file: 300 * MB,
}

const MIME_EXTENSIONS: Record<FileKind, Record<string, string>> = {
  audio: {
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/wav': '.wav',
    'audio/x-wav': '.wav',
    'audio/wave': '.wav',
    'audio/vnd.wave': '.wav',
    'audio/ogg': '.ogg',
    'audio/aac': '.aac',
    'audio/mp4': '.m4a',
    'audio/x-m4a': '.m4a',
    'audio/flac': '.flac',
    'audio/x-flac': '.flac',
    'audio/webm': '.webm',
  },
  image: {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/avif': '.avif',
  },
  file: {},
}

/** Used when the browser sends an unfamiliar MIME type but the extension is safe. */
const EXTENSION_FALLBACKS: Record<FileKind, string[]> = {
  audio: ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm'],
  image: ['.jpg', '.jpeg', '.png', '.webp', '.avif'],
  file: ['.zip', '.wav', '.mp3', '.flac', '.m4a', '.ogg', '.aiff', '.aif', '.rar', '.7z'],
}

/**
 * The extension is taken from an allow-list, never from the uploaded file
 * name, so a file called "cover.html" cannot be stored as HTML and later
 * served from the site.
 */
function resolveExtension(kind: FileKind, file: Express.Multer.File): string | null {
  const byMime = MIME_EXTENSIONS[kind][file.mimetype.toLowerCase()]
  if (byMime) return byMime

  const extension = path.extname(file.originalname).toLowerCase()
  const mimeLooksRight = kind === 'file' || file.mimetype.toLowerCase().startsWith(`${kind}/`)
  return mimeLooksRight && EXTENSION_FALLBACKS[kind].includes(extension) ? extension : null
}

function toHttpError(error: unknown): unknown {
  if (error instanceof HttpError) return error
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return new HttpError(413, 'file_too_large', 'That file is too large.')
    }
    return new HttpError(400, 'upload_error', `Upload failed: ${error.message}`)
  }
  return error
}

/**
 * Multipart middleware for a set of named file fields. Requests that are not
 * multipart pass straight through, so the same route also accepts JSON.
 */
export function createUploadMiddleware(dirs: UploadDirs, specs: FileFieldSpec[]): RequestHandler {
  if (specs.length === 0) {
    return (_req, _res, next) => next()
  }

  const byName = new Map(specs.map((spec) => [spec.name, spec]))

  const handler = multer({
    storage: multer.diskStorage({
      destination(_req, file, cb) {
        const spec = byName.get(file.fieldname)
        if (!spec) {
          cb(new HttpError(400, 'unexpected_file', `Unexpected file field "${file.fieldname}".`), '')
          return
        }
        const base = spec.visibility === 'public' ? dirs.publicDir : dirs.privateDir
        const dir = path.join(base, spec.folder)
        mkdir(dir, { recursive: true }).then(
          () => cb(null, dir),
          (error: unknown) => cb(error as Error, ''),
        )
      },
      filename(_req, file, cb) {
        const spec = byName.get(file.fieldname)
        const extension = spec ? resolveExtension(spec.kind, file) : null
        if (!spec || !extension) {
          const label = spec?.label ?? file.fieldname
          cb(
            new HttpError(
              400,
              'unsupported_file_type',
              `That file is not a supported ${label}. Allowed: ${EXTENSION_FALLBACKS[spec?.kind ?? 'file'].join(', ')}.`,
            ),
            '',
          )
          return
        }
        cb(null, `${randomUUID()}${extension}`)
      },
    }),
    limits: {
      // The largest allowed kind; smaller kinds are checked right after upload.
      fileSize: MAX_BYTES.file,
      files: specs.length,
      fields: 20,
      fieldSize: 1 * MB,
    },
  }).fields(specs.map((spec) => ({ name: spec.name, maxCount: 1 })))

  return (req, res, next) => {
    if (!req.is('multipart/form-data')) {
      next()
      return
    }
    handler(req, res, (error: unknown) => {
      if (error) {
        next(toHttpError(error))
        return
      }
      // Reject files that exceed the limit for their own kind, and clean up.
      const oversized = specs.filter((spec) => {
        const file = getUploadedFile(req, spec.name)
        return file !== undefined && file.size > MAX_BYTES[spec.kind]
      })
      if (oversized.length > 0) {
        for (const spec of specs) {
          const file = getUploadedFile(req, spec.name)
          if (file) void unlink(file.path).catch(() => undefined)
        }
        const spec = oversized[0]
        next(
          new HttpError(
            413,
            'file_too_large',
            `The ${spec.label} must be ${Math.round(MAX_BYTES[spec.kind] / MB)} MB or smaller.`,
          ),
        )
        return
      }
      next()
    })
  }
}

export function getUploadedFile(req: Request, field: string): Express.Multer.File | undefined {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined
  return files?.[field]?.[0]
}

/**
 * Turns a value stored in the database into an absolute path, or null when it
 * would escape the uploads folder (for example "../../etc/passwd").
 */
export function resolveStoredPath(dirs: UploadDirs, stored: string): string | null {
  const isPublic = stored.startsWith(PUBLIC_PREFIX)
  const relative = isPublic ? stored.slice(PUBLIC_PREFIX.length) : stored
  const base = isPublic ? dirs.publicDir : dirs.privateDir
  const absolute = path.resolve(base, relative)
  const inside = absolute === base || absolute.startsWith(base + path.sep)
  return inside ? absolute : null
}

/** Best-effort delete of a stored file. A missing file is not an error. */
export async function removeStoredFile(dirs: UploadDirs, stored: string): Promise<void> {
  const absolute = resolveStoredPath(dirs, stored)
  if (!absolute) return
  try {
    await unlink(absolute)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn(`Could not delete ${absolute}`, error)
    }
  }
}
