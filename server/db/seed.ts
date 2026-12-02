import { closeDb, getDb } from '../lib/db.js'
import { logger } from '../lib/logger.js'
import { checkPasswordStrength, hashPassword } from '../lib/password.js'
import { seedDemoContent } from './demo-catalog.js'
import { runMigrations } from './migrate.js'

/**
 * Prepares a fresh installation: applies the migrations, adds the demo
 * catalogue when the tables are empty, and — when ADMIN_USERNAME and
 * ADMIN_PASSWORD are set — creates or updates the administrator account.
 *
 *   npm run db:seed                      migrations + demo content
 *   npm run db:seed -- --no-demo         migrations only
 *   ADMIN_USERNAME=admin ADMIN_PASSWORD=... npm run db:seed
 *
 * Stop the app first when using the embedded database: only one process can
 * open it at a time. There is no password built into this script; the first
 * account is created here from the environment or with `npm run admin:reset`.
 */

const skipDemo = process.argv.includes('--no-demo')

/** Creates the administrator named in ADMIN_USERNAME / ADMIN_PASSWORD, if both are set. */
async function upsertAdmin(username: string, password: string, displayName: string): Promise<'created' | 'updated'> {
  const problem = checkPasswordStrength(password)
  if (problem) throw new Error(`ADMIN_PASSWORD is too weak. ${problem}`)

  const db = await getDb()
  const passwordHash = await hashPassword(password)
  const existing = await db.query<{ id: string }>('SELECT id FROM admin_users WHERE username = $1', [username])

  if (existing.rows[0]) {
    await db.query(
      `UPDATE admin_users
          SET password_hash = $2, display_name = $3, must_change_password = false, last_login_at = NULL
        WHERE id = $1`,
      [existing.rows[0].id, passwordHash, displayName],
    )
    // Any sessions opened with the old password are dropped.
    await db.query('DELETE FROM admin_sessions WHERE admin_id = $1', [existing.rows[0].id])
    return 'updated'
  }

  await db.query(
    'INSERT INTO admin_users (username, display_name, password_hash, must_change_password) VALUES ($1, $2, $3, false)',
    [username, displayName, passwordHash],
  )
  return 'created'
}

try {
  const db = await getDb()
  await runMigrations(db)

  if (!skipDemo) {
    await seedDemoContent()
  }

  const username = process.env.ADMIN_USERNAME?.trim()
  const password = process.env.ADMIN_PASSWORD
  if (username && password) {
    const outcome = await upsertAdmin(username, password, process.env.ADMIN_NAME?.trim() || 'A$AP Sky Admin')
    logger.info(`Administrator "${username}" ${outcome}`)
  } else {
    const { rows } = await db.query<{ count: string }>('SELECT count(*)::text AS count FROM admin_users')
    if (Number(rows[0]?.count ?? 0) === 0) {
      logger.info('No administrator yet. Create one with: npm run admin:reset')
    }
  }

  await closeDb()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
  await closeDb().catch(() => undefined)
}
