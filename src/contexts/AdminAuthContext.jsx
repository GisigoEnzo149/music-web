import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const AdminAuthContext = createContext(null);
const ADMIN_TOKEN_KEY = 'asap_sky_admin_token';

export function AdminAuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));

  const verifySession = useCallback(async (activeToken) => {
    if (!activeToken) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/admin-auth', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (!res.ok) throw new Error('Session expired');
      const data = await res.json();
      setAdmin(data.admin);
    } catch {
      setAdmin(null);
      setToken('');
      try {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
      } catch {
        // ignore
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession(token);
  }, [token, verifySession]);

  const login = async (username, password) => {
    const res = await fetch('/api/admin-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed.');
    setToken(data.token);
    setAdmin(data.admin);
    try {
      localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
    } catch {
      // ignore
    }
    return data.admin;
  };

  const logout = async () => {
    if (token) {
      await fetch('/api/admin-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'logout' }),
      }).catch(() => {});
    }
    setAdmin(null);
    setToken('');
    try {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // ignore
    }
  };

  const changePassword = async ({ currentPassword, newPassword, displayName }) => {
    const res = await fetch('/api/admin-auth', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: 'change_password',
        current_password: currentPassword,
        new_password: newPassword,
        display_name: displayName,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Password update failed.');
    setAdmin(data.admin);
    return data.admin;
  };

  const adminFetch = useCallback(
    async (url, options = {}) => {
      const headers = {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      };
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          setAdmin(null);
          setToken('');
          localStorage.removeItem(ADMIN_TOKEN_KEY);
        }
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data;
    },
    [token]
  );

  return (
    <AdminAuthContext.Provider
      value={{
        admin,
        token,
        loading,
        login,
        logout,
        changePassword,
        adminFetch,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export const useAdminAuth = () => useContext(AdminAuthContext);
