import { db } from '../lib/client.js'
import { config } from '../lib/config.js'
import { checkPasswordStrength } from '../lib/password-strength.js'
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from '../lib/password.js'
import type { ApiRequest, ApiResponse } from './context.js'
import { generateToken, getClientIp, logAdminActivity, setCors, sha256Hex, verifyAdminRequest } from './helpers.js'

/**
 * Administrator sign-in.
 *
 *   GET   Authorization: Bearer <token>            who am I
 *   POST  { action: 'login', username, password }  returns a session token
 *   POST  { action: 'logout' }                     ends the session
 *   POST  { action: 'change_password', current_password, new_password, display_name? }
 *
 * There is no built-in account. The first administrator is created on the
 * server with `npm run admin:create`, so the site never ships with a password
 * someone else knows.
 */

const ADMIN_COLUMNS = 'id, username, display_name, must_change_password, last_login_at'

// Sign-in attempts allowed per address and username within the window.
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 12
const attempts = new Map<string, { count: number; resetAt: number }>()

function allowAttempt(key: string): boolean {
  const now = Date.now()
  if (attempts.size > 5000) {
    for (const [storedKey, entry] of attempts) if (entry.resetAt <= now) attempts.delete(storedKey)
  }
  const entry = attempts.get(key)
  if (!entry || now > entry.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS })
    return true
  }
  entry.count += 1
  return entry.count <= MAX_ATTEMPTS
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
    if (req.method === 'GET') {
      const auth = await verifyAdminRequest(req, { allowPasswordChangeRequired: true })
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error })
      return res.status(200).json({ admin: auth.admin })
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' })
    }

    const { action } = req.body || {}
    const ip = getClientIp(req)

    if (action === 'login') {
      const { username, password } = req.body || {}
      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required.' })
      }

      const name = String(username).trim()
      const attemptKey = `${ip}:${name}`
      if (!allowAttempt(attemptKey)) {
        return res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes and try again.' })
      }

      const { data: admin, error } = await db.from('admin_users').select('*').eq('username', name).maybeSingle()

      // An unknown username is still checked against a dummy hash, so the
      // time this takes does not reveal which usernames exist.
      const passwordMatches = await verifyPassword(String(password), admin?.password_hash ?? DUMMY_PASSWORD_HASH)

      if (error || !admin || !passwordMatches) {
        await logAdminActivity({
          username: name,
          action: 'Failed administrator login attempt',
          entityType: 'auth',
          ip,
        })

        if (!admin && !error) {
          const { data: anyAdmin } = await db.from('admin_users').select('id').limit(1)
          if (!anyAdmin || anyAdmin.length === 0) {
            return res.status(401).json({
              error: 'No administrator account exists yet. Run "npm run admin:create" on the server to create the first one.',
            })
          }
        }
        return res.status(401).json({ error: 'Invalid administrator credentials.' })
      }

      const rawToken = generateToken(32)
      const now = new Date()
      const expiresAt = new Date(now.getTime() + config.adminSessionTtlHours * 3600 * 1000)

      const { error: sessionError } = await db.from('admin_sessions').insert({
        admin_id: admin.id,
        token_hash: sha256Hex(rawToken),
        ip_address: ip,
        user_agent: String(req.headers['user-agent'] || '').slice(0, 250),
        expires_at: expiresAt.toISOString(),
      })
      if (sessionError) throw sessionError

      await db.from('admin_users').update({ last_login_at: now.toISOString() }).eq('id', admin.id)
      attempts.delete(attemptKey)

      await logAdminActivity({
        username: admin.username,
        action: 'Administrator signed in',
        entityType: 'auth',
        ip,
      })

      return res.status(200).json({
        token: rawToken,
        admin: {
          id: admin.id,
          username: admin.username,
          display_name: admin.display_name,
          must_change_password: Boolean(admin.must_change_password),
          last_login_at: now.toISOString(),
        },
      })
    }

    if (action === 'logout') {
      const authHeader = req.headers.authorization || ''
      const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
      if (rawToken) {
        await db.from('admin_sessions').delete().eq('token_hash', sha256Hex(rawToken))
      }
      return res.status(200).json({ ok: true })
    }

    if (action === 'change_password') {
      const auth = await verifyAdminRequest(req, { allowPasswordChangeRequired: true })
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error })

      const { current_password, new_password, display_name } = req.body || {}
      if (!current_password || !new_password) {
        return res.status(400).json({ error: 'Current password and new password are required.' })
      }

      const problem = checkPasswordStrength(String(new_password))
      if (problem) {
        return res.status(400).json({ error: problem })
      }
      if (String(new_password) === String(current_password)) {
        return res.status(400).json({ error: 'Please choose a strong new password different from your current one.' })
      }

      const { data: fullAdmin } = await db.from('admin_users').select('*').eq('id', auth.admin.id).single()
      if (!fullAdmin || !(await verifyPassword(String(current_password), fullAdmin.password_hash))) {
        return res.status(401).json({ error: 'Current password is incorrect.' })
      }

      const updates: Record<string, unknown> = {
        password_hash: await hashPassword(String(new_password)),
        must_change_password: false,
      }
      if (typeof display_name === 'string' && display_name.trim()) updates.display_name = display_name.trim()

      const { data: updated, error: updateError } = await db
        .from('admin_users')
        .update(updates)
        .eq('id', auth.admin.id)
        .select(ADMIN_COLUMNS)
        .single()
      if (updateError) throw updateError

      // Any other device that was signed in with the old password is signed out.
      await db.from('admin_sessions').delete().eq('admin_id', auth.admin.id).neq('id', auth.session.id)

      await logAdminActivity({
        username: updated.username,
        action: 'Updated administrator password',
        entityType: 'auth',
        ip,
      })

      return res.status(200).json({ admin: updated, message: 'Password updated successfully.' })
    }

    return res.status(400).json({ error: 'Unsupported authentication action.' })
  } catch (error) {
    console.error('Admin auth error:', error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Authentication error.' })
  }
}
