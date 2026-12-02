import { createHash, randomBytes } from 'node:crypto'
import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { config } from '../lib/config.js'
import type { Database } from '../lib/db.js'
import { unauthorized } from '../lib/errors.js'
import { logger } from '../lib/logger.js'
import { toAuthUser, type UserRow } from './dto.js'

export const SESSION_COOKIE = 'asap_sky_session'
export const SESSION_TTL_MS = config.sessionTtlHours * 60 * 60 * 1000

export interface AuthUser {
  id: string
  email: string
  fullName: string
  role: 'admin' | 'editor'
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express typings are augmented through a namespace.
  namespace Express {
    interface Request {
      user?: AuthUser
      sessionToken?: string
    }
  }
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * The cookie is HttpOnly (JavaScript cannot read it) and SameSite=Lax (other
 * sites cannot trigger requests that carry it). The Secure flag is set when
 * the request arrives over HTTPS, so plain-HTTP local runs still work.
 */
function cookieOptions(req: Request) {
  const forwarded = req.headers['x-forwarded-proto']
  const overHttps =
    req.secure || forwarded === 'https' || (Array.isArray(forwarded) && forwarded.includes('https'))
  return { httpOnly: true, sameSite: 'lax' as const, secure: overHttps, path: '/' }
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_TTL_MS })
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions(req))
}

export async function createSession(
  db: Database,
  userId: string,
  meta: { userAgent?: string; ip?: string },
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)
  await db.query(
    `INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, hashToken(token), meta.userAgent?.slice(0, 255) ?? null, meta.ip ?? null, expiresAt],
  )
  return { token, expiresAt }
}

export async function deleteSession(db: Database, token: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
}

/** Signs out every other device, keeping only the session that made the request. */
export async function deleteOtherSessions(db: Database, userId: string, keepToken: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [userId, hashToken(keepToken)])
}

export function createAuthMiddleware(db: Database): { attachUser: RequestHandler; requireAuth: RequestHandler } {
  const attachUser: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token: unknown = req.cookies?.[SESSION_COOKIE]
      if (typeof token === 'string' && token.length > 0) {
        const { rows } = await db.query<UserRow>(
          `SELECT u.id, u.email, u.full_name, u.role
             FROM sessions s
             JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = $1
              AND s.expires_at > now()
              AND u.is_active`,
          [hashToken(token)],
        )
        if (rows[0]) {
          req.user = toAuthUser(rows[0])
          req.sessionToken = token
        }
      }
      next()
    } catch (error) {
      next(error)
    }
  }

  const requireAuth: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    next(req.user ? undefined : unauthorized())
  }

  return { attachUser, requireAuth }
}

/** Deletes expired sessions once an hour so the table stays small. */
export function startSessionCleanup(db: Database): () => void {
  const timer = setInterval(() => {
    db.query('DELETE FROM sessions WHERE expires_at < now()').catch((error: unknown) => {
      logger.warn('Session cleanup failed', error)
    })
  }, 60 * 60 * 1000)
  timer.unref()
  return () => clearInterval(timer)
}
