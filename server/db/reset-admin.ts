import { closeDb, getDb } from '../lib/db.js'
import { logger } from '../lib/logger.js'
import { checkPasswordStrength, hashPassword } from '../lib/password.js'
import { ask, askHidden } from '../lib/prompt.js'

/**
 * Resets an admin password and unlocks the account. Use it when the password
 * is forgotten or the account is locked after failed attempts.
 *
 *   npm run admin:reset
 *
 * Set ADMIN_EMAIL and ADMIN_PASSWORD to run it without prompts.
 */

async function readCredentials(): Promise<{ email: string; password: string; fullName: string }> {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const envPassword = process.env.ADMIN_PASSWORD
  if (envEmail && envPassword) {
    return { email: envEmail, password: envPassword, fullName: process.env.ADMIN_NAME?.trim() || 'Admin' }
  }

  if (!process.stdin.isTTY) {
    throw new Error('No terminal to read from. Set ADMIN_EMAIL and ADMIN_PASSWORD and run it again.')
  }

  console.log('\nReset an admin password. The new password is not shown while you type.\n')
  const email = (await ask('Admin email: ')).toLowerCase()
  const fullName = (await ask('Admin name (Enter to keep "Admin"): ')) || 'Admin'

  for (;;) {
    const password = await askHidden('New password: ')
    const problem = checkPasswordStrength(password)
    if (problem) {
      console.log(problem)
      continue
    }
    const again = await askHidden('Repeat the new password: ')
    if (again === password) return { email, password, fullName }
    console.log('The passwords did not match. Try again.')
  }
}

const db = await getDb()
try {
  const { email, password, fullName } = await readCredentials()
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
    // Any device that was still signed in must sign in again.
    await db.query('DELETE FROM sessions WHERE user_id = $1', [existing.rows[0].id])
    logger.info(`Password reset and account unlocked for ${email}`)
  } else {
    await db.query(`INSERT INTO users (email, full_name, password_hash, role) VALUES ($1, $2, $3, 'admin')`, [
      email,
      fullName,
      passwordHash,
    ])
    logger.info(`Created a new admin account for ${email}`)
  }
} catch (error) {
  logger.error('Could not reset the admin password', error)
  process.exitCode = 1
} finally {
  await closeDb()
}
