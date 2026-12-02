import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { usePlayer } from '../context/PlayerContext'
import { Footer } from './Footer'
import { Navbar } from './Navbar'
import { PlayerBar } from './PlayerBar'
import { cn } from '../lib/cn'

/** Returns to the top of the page when the route changes. */
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

/** Public storefront: header, page, footer and the sticky audio player. */
export function SiteLayout() {
  const { current } = usePlayer()

  return (
    <div className={cn('flex min-h-screen flex-col', current && 'pb-24')}>
      <ScrollToTop />
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <PlayerBar />
    </div>
  )
}
