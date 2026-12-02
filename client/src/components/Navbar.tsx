import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Lock, Menu, Moon, ShoppingCart, Sun, X } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { useTheme } from '../context/ThemeContext'
import { cn } from '../lib/cn'

const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/beats', label: 'Beats', end: false },
  { to: '/kits', label: 'Sound Kits', end: false },
  { to: '/services', label: 'Studio', end: false },
]

export function Navbar() {
  const { items } = useCart()
  const { theme, toggleTheme } = useTheme()
  const [open, setOpen] = useState(false)

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent font-display text-sm font-extrabold text-accent-contrast">
            S
          </span>
          <span className="font-display text-lg font-extrabold uppercase tracking-tight">A$AP Sky</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn('rounded-lg px-3 py-2 text-sm font-medium transition', isActive ? 'text-accent' : 'text-muted hover:text-text')
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>

          <Link
            to="/cart"
            aria-label={`Cart with ${items.length} item${items.length === 1 ? '' : 's'}`}
            className="relative rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text"
          >
            <ShoppingCart className="h-5 w-5" />
            {items.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-bold text-accent-contrast">
                {items.length}
              </span>
            )}
          </Link>

          <Link
            to="/admin"
            aria-label="Admin dashboard"
            className="hidden rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text md:inline-flex"
          >
            <Lock className="h-5 w-5" />
          </Link>

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label="Toggle menu"
            aria-expanded={open}
            className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text md:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-border bg-surface px-4 py-3 md:hidden">
          <ul className="space-y-1">
            {LINKS.map((link) => (
              <li key={link.to}>
                <NavLink
                  to={link.to}
                  end={link.end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    cn('block rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-surface-2 text-accent' : 'text-muted')
                  }
                >
                  {link.label}
                </NavLink>
              </li>
            ))}
            <li>
              <NavLink
                to="/admin"
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  cn('block rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-surface-2 text-accent' : 'text-muted')
                }
              >
                Admin
              </NavLink>
            </li>
          </ul>
        </nav>
      )}
    </header>
  )
}
