import express, { type Request, type RequestHandler, type Response } from 'express'
import helmet from 'helmet'
import adminAuthHandler from './api/admin-auth.js'
import adminManageHandler from './api/admin-manage.js'
import adminUploadHandler from './api/admin-upload.js'
import bookingsHandler from './api/bookings.js'
import checkoutHandler from './api/checkout.js'
import downloadHandler from './api/download.js'
import paymentsWebhookHandler from './api/payments-webhook.js'
import publicCatalogHandler from './api/public-catalog.js'
import type { ApiHandler, ApiRequest, ApiResponse } from './api/context.js'
import { config } from './lib/config.js'
import { PUBLIC_UPLOADS_DIR, CLIENT_DIST_DIR } from './lib/paths.js'
import { createLimiter } from './rate-limit.js'
import { createStorageRouter } from './routes/storage.js'

/**
 * The application: one server for the React app and its API.
 *
 * The API handlers are written against a small request/response interface
 * (see api/context.ts) so they stay independent of Express; `toExpress`
 * adapts them here. Everything under /api is JSON except the two streaming
 * storage routes, which use Express directly.
 */

function toExpress(handler: ApiHandler): RequestHandler {
  return (req: Request, res: Response) => {
    const apiReq: ApiRequest = {
      method: req.method,
      query: req.query as ApiRequest['query'],
      body: req.body,
      headers: req.headers,
      socket: req.socket,
      ip: req.ip,
    }

    const apiRes: ApiResponse = {
      status: (code: number) => {
        res.status(code)
        return apiRes
      },
      json: (body: unknown) => {
        res.json(body)
      },
      setHeader: (name: string, value: string) => {
        res.setHeader(name, value)
      },
      redirect: (status: number, url: string) => {
        res.redirect(status, url)
      },
      end: () => {
        res.end()
      },
    }

    Promise.resolve(handler(apiReq, apiRes)).catch((error: unknown) => {
      console.error('Unhandled API error:', error)
      if (!res.headersSent) {
        res.status(500).json({ error: error instanceof Error ? error.message : 'Unexpected server error.' })
      }
    })
  }
}

/**
 * Content Security Policy for the built app: scripts and styles come from the
 * site itself, media from the site, and audio may be played and inspected.
 * The production build needs no third-party origins at all.
 */
const contentSecurityPolicy = {
  directives: {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
    formAction: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    mediaSrc: ["'self'", 'data:', 'blob:'],
    connectSrc: ["'self'"],
    fontSrc: ["'self'", 'data:'],
    workerSrc: ["'self'", 'blob:'],
  },
  useDefaults: false,
}

export function createApp() {
  const app = express()

  if (config.trustProxy) app.set('trust proxy', 1)
  // A blank CSP header that Helmet would set is worse than none: the browser
  // would refuse to load the app's own stylesheet.
  app.disable('x-powered-by')
  app.use(helmet({ contentSecurityPolicy }))

  // The upload route streams the request body straight to disk, so it must
  // never be parsed into req.body first. Everything else gets the usual
  // JSON and form parsers.
  const jsonParser = express.json({ limit: '5mb' })
  const formParser = express.urlencoded({ extended: false, limit: '1mb' })
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/storage/upload/')) return next()
    jsonParser(req, res, (error) => {
      if (error) return next(error)
      formParser(req, res, next)
    })
  })

  // Public form submissions (bookings and checkout) get a per-IP cap.
  const publicWriteLimiter = createLimiter({
    windowMs: config.publicWriteWindowMs,
    limit: config.publicWriteLimit,
    message: 'Too many requests from this address. Please wait a few minutes and try again.',
  })

  // The media the pages reference directly (artwork, previews, studio photos).
  app.use('/uploads', express.static(PUBLIC_UPLOADS_DIR, { maxAge: '7d', index: false }))

  app.use('/api/storage', createStorageRouter())

  app.get('/api/public-catalog', toExpress(publicCatalogHandler))
  app.post('/api/public-catalog', toExpress(publicCatalogHandler))
  app.all('/api/admin-auth', toExpress(adminAuthHandler))
  app.all('/api/admin-manage', toExpress(adminManageHandler))
  app.all('/api/admin-upload', toExpress(adminUploadHandler))
  app.all('/api/bookings', publicWriteLimiter, toExpress(bookingsHandler))
  app.all('/api/checkout', publicWriteLimiter, toExpress(checkoutHandler))
  app.all('/api/download', toExpress(downloadHandler))
  app.all('/api/payments-webhook', toExpress(paymentsWebhookHandler))

  // Anything under /api that was not matched above is a wrong address, not a
  // page of the site: answer with a JSON 404 rather than the HTML shell.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' })
  })

  const indexHtml = process.env.NODE_ENV === 'production' ? `${CLIENT_DIST_DIR}/index.html` : undefined

  // In development the Vite middleware (mounted in index.ts) serves the app
  // and handles every other GET. In production the built files are served
  // with a catch-all that falls back to index.html so client routes work on a
  // fresh page load.
  if (config.isProduction) {
    app.use(express.static(CLIENT_DIST_DIR, { maxAge: '1h', index: false }))
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next()
      if (indexHtml) return res.sendFile(indexHtml)
      res.status(404).send('Build output not found. Run "npm run build" first.')
    })
  }

  return app
}
