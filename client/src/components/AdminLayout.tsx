import { Disc, KeyRound, LayoutDashboard, LogOut, MessageSquare, Music, ShoppingBag, Sliders } from 'lucide-react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { cn } from '../lib/cn'

const LINKS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/beats', label: 'Beats', icon: Music, end: false },
  { to: '/admin/kits', label: 'Sound kits', icon: Disc, end: false },
  { to: '/admin/services', label: 'Services', icon: Sliders, end: false },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag, end: false },
  { to: '/admin/inquiries', label: 'Inquiries', icon: MessageSquare, end: false },
  { to: '/admin/account', label: 'Account', icon: KeyRound, end: false },
]

/** Admin area: sidebar on desktop, a scrolling tab bar on small screens. */
export function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const signOut = async () => {
    await logout()
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-bg lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-border bg-surface lg:flex lg:min-h-screen lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex h-16 items-center justify-between px-5">
          <Link to="/admin" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent font-display text-sm font-extrabold text-accent-contrast">
              S
            </span>
            <span className="font-display text-base font-extrabold uppercase">A$AP Sky</span>
          </Link>
          <Link to="/" className="text-xs text-muted transition hover:text-text lg:hidden">
            View site
          </Link>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3 lg:pb-0">
          {LINKS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  isActive ? 'bg-surface-2 text-accent' : 'text-muted hover:bg-surface-2 hover:text-text',
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden lg:mt-auto lg:block lg:border-t lg:border-border lg:p-4">
          <p className="truncate text-sm font-medium">{user?.fullName}</p>
          <p className="truncate text-xs text-muted">{user?.email}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-3 inline-flex items-center gap-2 text-sm text-muted transition hover:text-text"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6 lg:justify-end lg:gap-4">
          <span className="truncate text-sm text-muted lg:hidden">{user?.email}</span>
          <div className="flex items-center gap-4">
            <Link to="/" className="hidden text-sm text-muted transition hover:text-text lg:inline">
              View site
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-text lg:hidden"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              Sign out
            </button>
          </div>
        </div>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
