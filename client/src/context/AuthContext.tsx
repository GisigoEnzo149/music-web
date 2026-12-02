import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../lib/api'
import type { AdminUser } from '../types'

interface AuthState {
  user: AdminUser | null
  /** True until the first admin account has been created. */
  needsSetup: boolean
  loading: boolean
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>
  setup: (fullName: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** Asks the server who is signed in and whether the first admin exists yet. */
async function fetchAuthState(): Promise<AuthState> {
  try {
    const [me, status] = await Promise.all([
      api<{ user: AdminUser | null }>('/api/auth/me'),
      api<{ needsSetup: boolean }>('/api/auth/setup-status'),
    ])
    return { user: me.user, needsSetup: status.needsSetup, loading: false }
  } catch {
    return { user: null, needsSetup: false, loading: false }
  }
}

/** Tracks the signed-in admin. The session itself lives in an HttpOnly cookie. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, needsSetup: false, loading: true })

  useEffect(() => {
    let cancelled = false
    fetchAuthState().then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const refresh = useCallback(async () => {
    setState(await fetchAuthState())
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const { user } = await api<{ user: AdminUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setState({ user, needsSetup: false, loading: false })
  }, [])

  const setup = useCallback(async (fullName: string, email: string, password: string) => {
    const { user } = await api<{ user: AdminUser }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password }),
    })
    setState({ user, needsSetup: false, loading: false })
  }, [])

  const logout = useCallback(async () => {
    await api<void>('/api/auth/logout', { method: 'POST' })
    setState((current) => ({ ...current, user: null }))
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, setup, logout, refresh }),
    [state, login, setup, logout, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
