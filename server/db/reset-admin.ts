import { closeDb, getDb } from '../lib/db.js'
import { logger } from '../lib/logger.js'
import { checkPasswordStrength, hashPassword } from '../lib/password.js'
import { ask, askHidden } from '../lib/prompt.js'

/**
 * Creates the first administrator, or resets the password of an existing one
 * and signs every device out. Use it when the password is forgotten or the
 * account does not exist yet.
 *
 *   npm run admin:reset
 *
 * Set ADMIN_USERNAME and ADMIN_PASSWORD to run it without prompts. The
 * password is checked against the strength rules before it is stored, and it
 * is never written anywhere except as a hash in the database.
 */

async function readCredentials(): Promise<{ username: string; password: string; displayName: string }> {
  const envUsername = process.env.ADMIN_USERNAME?.trim()
  const envPassword = process.env.ADMIN_PASSWORD
  if (envUsername && envPassword) {
    return { username: envUsername, password: envPassword, displayName: process.env.ADMIN_NAME?.trim() || 'A$AP Sky Admin' }
  }

  if (!process.stdin.isTTY) {
    throw new Error('No terminal to read from. Set ADMIN_USERNAME and ADMIN_PASSWORD and run it again.')
  }

  console.log('\nCreate or reset the administrator account. The password is not shown while you type.\n')
  const username = (await ask('Admin username: ')).trim() || 'admin'
  const displayName = (await ask('Display name (Enter to keep "A$AP Sky Admin"): ')) || 'A$AP Sky Admin'

  for (;;) {
    const password = await askHidden('New password: ')
    const problem = checkPasswordStrength(password)
    if (problem) {
      console.log(problem)
      continue
    }
    const again = await askHidden('Repeat the new password: ')
    if (again === password) return { username, password, displayName }
    console.log('The passwords did not match. Try again.')
  }
}

try {
  const db = await getDb()
  const { username, password, displayName } = await readCredentials()
  const passwordHash = await hashPassword(password)

  const existing = await db.query<{ id: string }>('SELECT id FROM admin_users WHERE username = $1', [username])

  if (existing.rows[0]) {
    await db.query(
      `UPDATE admin_users
          SET password_hash = $2, display_name = $3, must_change_password = false
        WHERE id = $1`,
      [existing.rows[0].id, passwordHash, displayName],
    )
    await db.query('DELETE FROM admin_sessions WHERE admin_id = $1', [existing.rows[0].id])
    logger.info(`Password reset for "${username}". Every signed-in device has been signed out.`)
  } else {
    await db.query(
      'INSERT INTO admin_users (username, display_name, password_hash, must_change_password) VALUES ($1, $2, $3, false)',
      [username, displayName, passwordHash],
    )
    logger.info(`Administrator "${username}" created. Sign in at /admin/login.`)
  }

  await closeDb()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
  await closeDb().catch(() => undefined)
}
