import { closeDb, getDb } from '../lib/db.js'
import { logger } from '../lib/logger.js'
import { checkPasswordStrength, hashPassword } from '../lib/password.js'
import { PRIVATE_UPLOADS_DIR, PUBLIC_UPLOADS_DIR } from '../lib/paths.js'
import { seedDemoCatalog } from './demo-catalog.js'
import { runMigrations } from './migrate.js'

/**
 * Prepares the database: applies migrations, optionally adds demo content and,
 * when ADMIN_EMAIL and ADMIN_PASSWORD are set, creates the admin account.
 *
 *   npm run db:seed                 migrations + demo content
 *   npm run db:seed -- --no-demo    migrations only
 *
 * Stop the app first when using the embedded database: only one process can
 * open it at a time.
 */

const skipDemo = process.argv.includes('--no-demo')

/** Creates the admin named in ADMIN_EMAIL / ADMIN_PASSWORD, if both are set. */
async function upsertAdmin(
  email: string,
  password: string,
  fullName: string,
): Promise<'created' | 'updated'> {
  const problem = checkPasswordStrength(password)
  if (problem) throw new Error(`ADMIN_PASSWORD is too weak. ${problem}`)

  const db = await getDb()
  const existing = await db.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email])
  const passwordHash = await hashPassword(password)

  if (existing.rows[0]) {
    await db.query(
      `UPDATE users
          SET password_hash = $2, full_name = $3, is_active = true,
              failed_login_attempts = 0, locked_until = NULL
        WHERE id = $1`,
      [existing.rows[0].id, passwordHash, fullName],
    )
    await db.query('DELETE FROM sessions WHERE user_id = $1', [existing.rows[0].id])
    return 'updated'
  }

  await db.query(
    `INSERT INTO users (email, full_name, password_hash, role) VALUES ($1, $2, $3, 'admin')`,
    [email, fullName, passwordHash],
  )
  return 'created'
}

const db = await getDb()
try {
  await runMigrations(db)

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  if (email && password) {
    const outcome = await upsertAdmin(email, password, process.env.ADMIN_NAME?.trim() || 'Admin')
    logger.info(`Admin account ${outcome}: ${email}`)
  } else {
    logger.info('No ADMIN_EMAIL / ADMIN_PASSWORD set, so no admin was created here.')
    logger.info('Open /admin in the browser to create the first admin account.')
  }

  if (skipDemo) {
    logger.info('Skipped demo content (--no-demo)')
  } else {
    await seedDemoCatalog(db, { publicDir: PUBLIC_UPLOADS_DIR, privateDir: PRIVATE_UPLOADS_DIR })
  }
} catch (error) {
  logger.error('Seed failed', error)
  process.exitCode = 1
} finally {
  await closeDb()
}
