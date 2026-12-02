import { readFile } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import express from 'express'
import { runMigrations } from './db/migrate.js'
import { config } from './lib/config.js'
import { closeDb, getDb } from './lib/db.js'
import { logger } from './lib/logger.js'
import { PRIVATE_UPLOADS_DIR, PROJECT_ROOT, PUBLIC_UPLOADS_DIR } from './lib/paths.js'
import { createApp, errorHandler } from './app.js'
import { startSessionCleanup } from './auth.js'

const db = await getDb()

if (config.autoMigrate) {
  await runMigrations(db)
} else {
  logger.info('AUTO_MIGRATE=false, skipping migrations')
}

const app = createApp({ db, dirs: { publicDir: PUBLIC_UPLOADS_DIR, privateDir: PRIVATE_UPLOADS_DIR } })
const httpServer = http.createServer(app)

/** The React app lives in client/; this file and the rest of the API live in server/. */
const CLIENT_DIR = path.join(PROJECT_ROOT, 'client')

/** Serves index.html for client-side routes such as /beats or /admin. */
const isPageRequest = (req: express.Request) =>
  (req.method === 'GET' || req.method === 'HEAD') && req.accepts('html') !== false

if (config.isProduction) {
  const dist = path.join(CLIENT_DIR, 'dist')
  app.use(express.static(dist, { index: false, maxAge: '1h' }))
  app.use((req, res, next) => {
    if (!isPageRequest(req)) return next()
    res.sendFile(path.join(dist, 'index.html'), (error) => {
      if (error) next(error)
    })
  })
} else {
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
  app.use(async (req, res, next) => {
    if (!isPageRequest(req)) return next()
    try {
      const template = await readFile(path.join(CLIENT_DIR, 'index.html'), 'utf8')
      const html = await vite.transformIndexHtml(req.originalUrl, template)
      res.status(200).set({ 'Content-Type': 'text/html' }).end(html)
    } catch (error) {
      vite.ssrFixStacktrace(error as Error)
      next(error)
    }
  })
}

app.use(errorHandler)

httpServer.listen(config.port, '0.0.0.0', () => {
  logger.info(`A$AP Sky is running at http://localhost:${config.port} (${config.env})`)
})

const stopSessionCleanup = startSessionCleanup(db)

async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, shutting down`)
  stopSessionCleanup()
  httpServer.close()
  await closeDb().catch((error: unknown) => logger.warn('Could not close the database cleanly', error))
  process.exit(0)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
