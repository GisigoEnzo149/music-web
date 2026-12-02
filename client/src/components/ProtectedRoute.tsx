import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Spinner } from './ui'

/** Gate for the admin area. Sends visitors to the sign-in page when needed. */
export function ProtectedRoute() {
  const { user, needsSetup, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Checking your session" />
      </div>
    )
  }

  if (needsSetup || !user) return <Navigate to="/admin/login" replace />

  return <Outlet />
}
