import express, { type Express, type NextFunction, type Request, type Response } from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import multer from 'multer'
import { ZodError } from 'zod'
import { config } from '../lib/config.js'
import type { Database } from '../lib/db.js'
import { HttpError, notFound } from '../lib/errors.js'
import { logger } from '../lib/logger.js'
import { createApiRouter } from './routes/index.js'
import type { UploadDirs } from './uploads.js'

export interface AppOptions {
  db: Database
  dirs: UploadDirs
}

/**
 * Builds the API application. The caller adds the frontend (Vite in
 * development, the built files in production) and then the error handler.
 */
export function createApp({ db, dirs }: AppOptions): Express {
  const app = express()
  app.disable('x-powered-by')
  if (config.trustProxy) app.set('trust proxy', 1)

  app.use(
    helmet({
      // Development serves the app through Vite, which needs inline scripts
      // and HMR sockets; the strict policy applies to production only.
      contentSecurityPolicy: config.isProduction
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
              imgSrc: ["'self'", 'data:', 'blob:'],
              mediaSrc: ["'self'", 'blob:'],
              connectSrc: ["'self'"],
              objectSrc: ["'none'"],
              baseUri: ["'self'"],
              formAction: ["'self'"],
              frameAncestors: ["'none'"],
              // Would rewrite http:// asset URLs to https:// and break a
              // plain-HTTP local run.
              upgradeInsecureRequests: null,
            },
          }
        : false,
      frameguard: config.isProduction,
      crossOriginEmbedderPolicy: false,
    }),
  )

  app.use(cookieParser())
  app.use(express.json({ limit: '256kb' }))

  // Previews and cover art. Supports range requests, so the audio player can seek.
  app.use('/uploads', express.static(dirs.publicDir, { maxAge: '7d', fallthrough: false }))

  app.use('/api', createApiRouter(db, dirs))
  app.use('/api', () => {
    throw notFound('API route not found.')
  })

  return app
}

/** Turns any error into a JSON body. Must be registered last. */
export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) return

  if (error instanceof HttpError) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details },
    })
    return
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'validation_error',
        message: 'Please check the highlighted fields.',
        details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    })
    return
  }

  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    res.status(status).json({ error: { code: 'upload_error', message: error.message } })
    return
  }

  // Malformed JSON, missing files and similar client mistakes carry a 4xx
  // status from Express or from the static file handler.
  const status = (error as { status?: unknown; statusCode?: unknown }).status ?? (error as { statusCode?: unknown }).statusCode
  if (typeof status === 'number' && status >= 400 && status < 500) {
    if (status === 404) {
      res.status(404).json({ error: { code: 'not_found', message: 'Not found.' } })
      return
    }
    const message = status === 413 ? 'The upload is too large.' : 'The request could not be read.'
    res.status(status).json({ error: { code: 'bad_request', message } })
    return
  }

  logger.error('Unhandled error', error)
  res.status(500).json({ error: { code: 'internal_error', message: 'Something went wrong. Please try again.' } })
}
