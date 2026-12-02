import { Router, type RequestHandler } from 'express'
import type { Database } from '../../lib/db.js'
import { HttpError, badRequest, conflict, unauthorized } from '../../lib/errors.js'
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from '../../lib/password.js'
import {
  clearSessionCookie,
  createSession,
  deleteOtherSessions,
  deleteSession,
  setSessionCookie,
} from '../auth.js'
import { toAuthUser, type UserRow } from '../dto.js'
import { createLimiter } from '../rate-limit.js'
import { changePasswordSchema, loginSchema, parse, setupSchema } from '../validation.js'

/** After this many wrong passwords the account is locked for LOCK_MINUTES. */
const MAX_FAILED_ATTEMPTS = 8
const LOCK_MINUTES = 15
/** Serialises first-admin creation so two simultaneous requests cannot both win. */
const SETUP_LOCK_ID = 0x5a17_0002

interface LoginRow extends UserRow {
  password_hash: string
  is_active: boolean
  failed_login_attempts: number
  locked_until: Date | string | null
}

export function createAuthRouter(db: Database, requireAuth: RequestHandler): Router {
  const router = Router()
  const limiter = createLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    message: 'Too many attempts. Wait 15 minutes and try again.',
  })

  /** True until the first admin account exists; the sign-in page then offers setup. */
  router.get('/setup-status', async (_req, res) => {
    const { rows } = await db.query<{ count: number }>('SELECT count(*)::int AS count FROM users')
    res.json({ needsSetup: rows[0].count === 0 })
  })

  /** One-time creation of the first admin. Disabled automatically afterwards. */
  router.post('/setup', limiter, async (req, res) => {
    const input = parse(setupSchema, req.body)
    const passwordHash = await hashPassword(input.password)

    const user = await db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock($1)', [SETUP_LOCK_ID])
      const existing = await tx.query('SELECT 1 FROM users LIMIT 1')
      if (existing.rows.length > 0) {
        throw conflict('An admin account already exists. Sign in instead.')
      }
      const { rows } = await tx.query<UserRow>(
        `INSERT INTO users (email, full_name, password_hash, role)
         VALUES ($1, $2, $3, 'admin')
         RETURNING id, email, full_name, role`,
        [input.email, input.fullName, passwordHash],
      )
      return rows[0]
    })

    const session = await createSession(db, user.id, { userAgent: req.get('user-agent'), ip: req.ip })
    setSessionCookie(req, res, session.token)
    res.status(201).json({ user: toAuthUser(user) })
  })

  router.post('/login', limiter, async (req, res) => {
    const input = parse(loginSchema, req.body)
    const { rows } = await db.query<LoginRow>(
      `SELECT id, email, full_name, role, password_hash, is_active, failed_login_attempts, locked_until
         FROM users WHERE email = $1`,
      [input.email],
    )
    const user = rows[0]

    if (!user) {
      // Spend the same time as a real check so timing does not reveal
      // whether the email address is registered.
      await verifyPassword(input.password, DUMMY_PASSWORD_HASH)
      throw unauthorized('Invalid email or password.')
    }

    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      const until = new Date(user.locked_until).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
      throw new HttpError(423, 'account_locked', `Account locked after too many attempts. Try again after ${until}.`)
    }

    const passwordMatches = await verifyPassword(input.password, user.password_hash)
    if (!user.is_active || !passwordMatches) {
      const attempts = user.failed_login_attempts + 1
      const locked = attempts >= MAX_FAILED_ATTEMPTS
      await db.query(
        'UPDATE users SET failed_login_attempts = $2, locked_until = $3 WHERE id = $1',
        [
          user.id,
          locked ? 0 : attempts,
          locked ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null,
        ],
      )
      throw unauthorized('Invalid email or password.')
    }

    await db.query(
      'UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = now() WHERE id = $1',
      [user.id],
    )
    const session = await createSession(db, user.id, { userAgent: req.get('user-agent'), ip: req.ip })
    setSessionCookie(req, res, session.token)
    res.json({ user: toAuthUser(user) })
  })

  router.post('/logout', async (req, res) => {
    if (req.sessionToken) await deleteSession(db, req.sessionToken)
    clearSessionCookie(req, res)
    res.status(204).end()
  })

  router.get('/me', (req, res) => {
    res.json({ user: req.user ?? null })
  })

  router.post('/change-password', requireAuth, async (req, res) => {
    const input = parse(changePasswordSchema, req.body)
    const user = req.user!

    const { rows } = await db.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [user.id],
    )
    if (!rows[0] || !(await verifyPassword(input.currentPassword, rows[0].password_hash))) {
      throw unauthorized('Your current password is incorrect.')
    }
    if (input.currentPassword === input.newPassword) {
      throw badRequest('Choose a password you have not used here before.')
    }

    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
      user.id,
      await hashPassword(input.newPassword),
    ])
    // A password change signs out every other device.
    if (req.sessionToken) await deleteOtherSessions(db, user.id, req.sessionToken)
    res.status(204).end()
  })

  return router
}
