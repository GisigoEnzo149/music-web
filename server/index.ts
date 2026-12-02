import { readFile } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { runMigrations } from './db/migrate.js'
import { config } from './lib/config.js'
import { closeDb, getDb } from './lib/db.js'
import { logger } from './lib/logger.js'
import { CLIENT_DIR, PROJECT_ROOT } from './lib/paths.js'
import { createApp } from './app.js'

/**
 * Boots the whole application: one process, one port.
 *
 * Migrations run first so the API never answers against an older schema. The
 * React app in client/ and the API under /api are served from the same port;
 * in development Vite compiles the React code on request, and in production
 * the built files in client/dist are served instead.
 */

const db = await getDb()

if (config.autoMigrate) {
  await runMigrations(db)
} else {
  logger.info('AUTO_MIGRATE=false, skipping migrations')
}

const app = createApp()
const httpServer = http.createServer(app)

/** A request for a page of the app rather than a file Vite already served. */
const isPageRequest = (req: http.IncomingMessage): boolean =>
  (req.method === 'GET' || req.method === 'HEAD') && String(req.headers.accept || '').includes('text/html')

if (!config.isProduction) {
  // One process for the whole app: Vite compiles the React code on request
  // and hands everything else to Express, so there is no second port.
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({
    configFile: path.join(PROJECT_ROOT, 'vite.config.ts'),
    root: CLIENT_DIR,
    appType: 'custom',
    logLevel: 'warn',
    server: {
      middlewareMode: true,
      // Needed when the dev server is reached through a preview URL or tunnel.
      allowedHosts: true,
      hmr: process.env.VITE_HMR === 'false' ? false : { server: httpServer },
    },
  })
  app.use(vite.middlewares)
  // Vite serves files it recognises; everything else that asks for HTML is a
  // client-side route (/beats, /admin, ...) and gets index.html.
  app.use((req, res, next) => {
    if (!isPageRequest(req)) return next()
    void (async () => {
      try {
        const template = await readFile(path.join(CLIENT_DIR, 'index.html'), 'utf8')
        const html = await vite.transformIndexHtml(req.url || '/', template)
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html)
      } catch (error) {
        vite.ssrFixStacktrace(error as Error)
        next(error)
      }
    })()
  })
}

httpServer.listen(config.port, '0.0.0.0', () => {
  logger.info(`A$AP Sky is running at http://localhost:${config.port} (${config.env})`)
})

async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down`)
  httpServer.close()
  await closeDb().catch((error: unknown) => logger.warn('Could not close the database cleanly', error))
  process.exit(0)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))