import { Link } from 'react-router-dom'

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <p className="font-display text-lg font-extrabold uppercase">A$AP Sky</p>
          <p className="mt-2 max-w-sm text-sm text-muted">
            Sound is my language. Beats, sound kits and studio engineering for artists who want their sound to stand out.
          </p>
        </div>

        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-muted">Explore</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link to="/beats" className="text-muted transition hover:text-text">Beats</Link></li>
            <li><Link to="/kits" className="text-muted transition hover:text-text">Sound kits</Link></li>
            <li><Link to="/services" className="text-muted transition hover:text-text">Studio services</Link></li>
            <li><Link to="/cart" className="text-muted transition hover:text-text">Cart</Link></li>
          </ul>
        </div>

        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-muted">Manage</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link to="/orders" className="text-muted transition hover:text-text">Find my order</Link></li>
            <li><Link to="/admin" className="text-muted transition hover:text-text">Admin dashboard</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-border">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-muted sm:px-6 lg:px-8">
          © {new Date().getFullYear()} A$AP Sky. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
