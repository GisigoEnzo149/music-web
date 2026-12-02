import { Router } from 'express'
import type { Database } from '../../lib/db.js'
import { createAuthMiddleware } from '../auth.js'
import type { UploadDirs } from '../uploads.js'
import { createAdminRouter } from './admin.js'
import { createAuthRouter } from './auth.js'
import { createCatalogRouter } from './catalog.js'
import { createInquiriesRouter } from './inquiries.js'
import { createOrdersRouter } from './orders.js'

/** Everything under /api. */
export function createApiRouter(db: Database, dirs: UploadDirs): Router {
  const router = Router()
  const { attachUser, requireAuth } = createAuthMiddleware(db)

  // Identifies the signed-in admin (if any) for every API request.
  router.use(attachUser)

  router.use('/auth', createAuthRouter(db, requireAuth))
  router.use(createCatalogRouter(db))
  router.use('/orders', createOrdersRouter(db, dirs))
  router.use('/inquiries', createInquiriesRouter(db))
  router.use('/admin', createAdminRouter(db, dirs, requireAuth))

  return router
}
