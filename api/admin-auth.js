import supabase from './db-client.js';
import {
  setCors,
  ensureInitialAdmin,
  hashPassword,
  verifyPassword,
  generateToken,
  sha256Hex,
  verifyAdminRequest,
  logAdminActivity,
  getClientIp,
} from '../src/server/helpers.js';

// Basic in-memory rate-limit window per serverless warm instance + activity log audit
const loginAttempts = new Map();

function checkRateLimit(key) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const entry = loginAttempts.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  loginAttempts.set(key, entry);
  return entry.count <= 12;
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    // Guarantee initial 'admin' account exists (hashed, never resetting existing password)
    await ensureInitialAdmin();

    if (req.method === 'GET') {
      const auth = await verifyAdminRequest(req, { allowPasswordChangeRequired: true });
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
      return res.status(200).json({ admin: auth.admin });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { action } = req.body || {};
    const ip = getClientIp(req);

    if (action === 'login') {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required.' });
      }

      if (!checkRateLimit(`${ip}:${username}`)) {
        return res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes and try again.' });
      }

      const { data: admin, error } = await supabase
        .from('admin_users')
        .select('*')
        .eq('username', String(username).trim())
        .maybeSingle();

      if (error || !admin || !verifyPassword(password, admin.password_hash, admin.password_salt)) {
        await logAdminActivity({
          username: String(username).trim(),
          action: 'Failed administrator login attempt',
          entityType: 'auth',
          ip,
        });
        return res.status(401).json({ error: 'Invalid administrator credentials.' });
      }

      const rawToken = generateToken(32);
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      const nowIso = new Date().toISOString();

      await supabase.from('admin_sessions').insert({
        admin_id: admin.id,
        token_hash: tokenHash,
        ip_address: ip,
        user_agent: String(req.headers['user-agent'] || '').slice(0, 250),
        expires_at: expiresAt,
        created_at: nowIso,
      });

      await supabase.from('admin_users').update({ last_login_at: nowIso }).eq('id', admin.id);

      await logAdminActivity({
        username: admin.username,
        action: 'Administrator signed in',
        entityType: 'auth',
        ip,
      });

      return res.status(200).json({
        token: rawToken,
        admin: {
          id: admin.id,
          username: admin.username,
          display_name: admin.display_name,
          must_change_password: Boolean(admin.must_change_password),
          last_login_at: nowIso,
        },
      });
    }

    if (action === 'logout') {
      const authHeader = req.headers.authorization || '';
      const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (rawToken) {
        const tokenHash = sha256Hex(rawToken);
        await supabase.from('admin_sessions').delete().eq('token_hash', tokenHash);
      }
      return res.status(200).json({ ok: true });
    }

    if (action === 'change_password') {
      const auth = await verifyAdminRequest(req, { allowPasswordChangeRequired: true });
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

      const { current_password, new_password, display_name } = req.body || {};
      if (!current_password || !new_password) {
        return res.status(400).json({ error: 'Current password and new password are required.' });
      }
      if (String(new_password).length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      }
      if (String(new_password) === '@321' || String(new_password) === current_password) {
        return res.status(400).json({ error: 'Please choose a strong new password different from your current/initial password.' });
      }

      const { data: fullAdmin } = await supabase
        .from('admin_users')
        .select('*')
        .eq('id', auth.admin.id)
        .single();

      if (!verifyPassword(current_password, fullAdmin.password_hash, fullAdmin.password_salt)) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }

      const { hash, salt } = hashPassword(new_password);
      const updates = {
        password_hash: hash,
        password_salt: salt,
        must_change_password: false,
      };
      if (display_name?.trim()) updates.display_name = display_name.trim();

      const { data: updated, error: updErr } = await supabase
        .from('admin_users')
        .update(updates)
        .eq('id', auth.admin.id)
        .select('id, username, display_name, must_change_password, last_login_at')
        .single();

      if (updErr) throw updErr;

      await logAdminActivity({
        username: updated.username,
        action: 'Updated administrator password',
        entityType: 'auth',
        ip,
      });

      return res.status(200).json({ admin: updated, message: 'Password updated successfully.' });
    }

    return res.status(400).json({ error: 'Unsupported authentication action.' });
  } catch (err) {
    console.error('Admin auth error:', err);
    return res.status(500).json({ error: err.message || 'Authentication error.' });
  }
}
