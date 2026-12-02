import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  Sun,
  Moon,
  Menu,
  X,
  Trash2,
  ArrowRight,
  Disc3,
  Plus,
  Minus,
} from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { useCart } from '../../contexts/CartContext';
import { useStoreData } from '../../contexts/StoreDataContext';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import PersistentMiniPlayer from '../audio/PersistentMiniPlayer';
import BrandIntroOverlay from '../visuals/BrandIntroOverlay';
import { formatRwf } from '../../lib/formatters';

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/beats', label: 'Beats' },
  { to: '/kits', label: 'Kits' },
  { to: '/bookings', label: 'Bookings' },
  { to: '/about', label: 'About Us' },
];

export default function PublicLayout() {
  const { theme, toggleTheme } = useTheme();
  const {
    items,
    totalCount,
    estimatedSubtotalRwf,
    isDrawerOpen,
    setIsDrawerOpen,
    updateItemQuantity,
    removeFromCart,
    clearCart,
  } = useCart();
  const { settings, siteContent, loading } = useStoreData();
  const { currentTrack } = useAudioPlayer();
  const location = useLocation();
  const navigate = useNavigate();

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  const footerContent = siteContent?.closing_cta || {};
  const promoBanner = settings?.promotional_banner;

  return (
    <div className={`min-h-screen flex flex-col bg-app text-primary-app ${currentTrack ? 'pb-24' : ''}`}>
      <BrandIntroOverlay isReady={!loading} />

      {/* Optional Admin-Controlled Promotional Top Bar */}
      {promoBanner?.enabled && promoBanner?.text && (
        <div className="bg-violet-600 text-white text-xs font-mono-tech tracking-wider py-2 px-4 text-center">
          {promoBanner.text}
        </div>
      )}

      {/* Adaptive Immersive Public Header (Zero Admin Links!) */}
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled
            ? 'glass-panel py-3 shadow-lg'
            : 'bg-transparent py-5 border-b border-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 group"
            aria-label="A$AP Sky Home"
          >
            <div className="w-9 h-9 rounded-xl bg-violet-600/20 border border-violet-500/40 flex items-center justify-center group-hover:bg-violet-600 group-hover:text-white transition">
              <Disc3 className="w-5 h-5 text-violet-400 group-hover:text-white transition" />
            </div>
            <div className="font-display font-extrabold text-xl tracking-tight">
              A$AP <span className="text-violet-500">SKY</span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative px-4 py-2 rounded-full text-sm font-medium transition ${
                    isActive
                      ? 'text-primary-app bg-violet-500/15 border border-violet-500/35'
                      : 'text-secondary-app hover:text-primary-app'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Controls: Theme Switch + Live Cart + Mobile Menu */}
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-full border border-subtle-app bg-surface-app/70 text-secondary-app hover:text-primary-app hover:border-violet-500/40 transition"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="relative flex items-center gap-2 px-3.5 py-2 rounded-full border border-subtle-app bg-surface-app/80 hover:border-violet-500/50 transition"
              aria-label="Open shopping cart"
            >
              <ShoppingBag className="w-4 h-4 text-violet-400" />
              <span className="font-mono-tech text-xs font-semibold">{totalCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2.5 rounded-full border border-subtle-app bg-surface-app/80 text-primary-app"
              aria-label="Toggle mobile navigation"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Responsive Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden glass-panel border-t border-subtle-app mt-3 overflow-hidden"
            >
              <nav className="flex flex-col px-4 py-4 gap-1.5">
                {NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `px-4 py-3 rounded-xl text-base font-medium ${
                        isActive
                          ? 'bg-violet-600 text-white'
                          : 'text-secondary-app hover:bg-elevated-app hover:text-primary-app'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Smooth Page Transition Container */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Distinctive Editorial Footer (Strictly No Admin Links) */}
      <footer className="border-t border-subtle-app bg-secondary-app mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-violet-600/20 border border-violet-500/40 flex items-center justify-center">
                  <Disc3 className="w-4 h-4 text-violet-400" />
                </div>
                <span className="font-display font-extrabold text-xl">
                  A$AP <span className="text-violet-500">SKY</span>
                </span>
              </Link>
              <p className="mt-4 text-sm text-secondary-app max-w-sm leading-relaxed">
                {footerContent.footer_description ||
                  'Independent music producer, beatmaker, and audio engineer crafting forward-leaning records, custom sound design, and studio-grade mixes from Kigali, Rwanda.'}
              </p>
              <div className="mt-5 font-mono-tech text-xs text-muted-app space-y-1">
                <div>{settings.location || 'Kigali, Rwanda'}</div>
                <div>
                  <a href={`mailto:${settings.contact_email || 'studio@asapsky.rw'}`} className="hover:text-violet-400">
                    {settings.contact_email || 'studio@asapsky.rw'}
                  </a>
                </div>
                {settings.contact_phone && <div>{settings.contact_phone}</div>}
              </div>
            </div>

            <div className="md:col-span-3">
              <h3 className="font-mono-tech text-xs uppercase tracking-[0.2em] text-muted-app mb-4">
                Explore
              </h3>
              <ul className="space-y-2.5 text-sm text-secondary-app">
                <li><Link to="/" className="hover:text-primary-app">Home</Link></li>
                <li><Link to="/beats" className="hover:text-primary-app">Beat Marketplace</Link></li>
                <li><Link to="/kits" className="hover:text-primary-app">The Sound Library</Link></li>
                <li><Link to="/bookings" className="hover:text-primary-app">Studio Bookings</Link></li>
                <li><Link to="/about" className="hover:text-primary-app">About A$AP Sky</Link></li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <h3 className="font-mono-tech text-xs uppercase tracking-[0.2em] text-muted-app mb-4">
                Licensing & Policies
              </h3>
              <ul className="space-y-2.5 text-sm text-secondary-app">
                <li><Link to="/info/licensing" className="hover:text-primary-app">Beat Licensing Information</Link></li>
                <li><Link to="/info/faq" className="hover:text-primary-app">Frequently Asked Questions</Link></li>
                <li><Link to="/info/terms" className="hover:text-primary-app">Terms & Conditions</Link></li>
                <li><Link to="/info/privacy" className="hover:text-primary-app">Privacy Policy</Link></li>
                <li><Link to="/info/refunds" className="hover:text-primary-app">Refund Policy</Link></li>
              </ul>
              {settings.socials && (
                <div className="mt-6 flex flex-wrap gap-3 text-xs font-mono-tech text-muted-app">
                  {Object.entries(settings.socials)
                    .filter(([, url]) => Boolean(url))
                    .map(([platform, url]) => (
                      <a
                        key={platform}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-full border border-subtle-app hover:border-violet-500/50 hover:text-primary-app uppercase"
                      >
                        {platform}
                      </a>
                    ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-subtle-app flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-app">
            <div>&copy; {new Date().getFullYear()} {settings.brand_name || 'A$AP Sky'}. All rights reserved.</div>
            <div className="font-mono-tech">CURRENCY: {settings.currency || 'RWF'} // KIGALI STUDIO</div>
          </div>
        </div>
      </footer>

      {/* Shopping Cart Slide-Over Drawer */}
      <AnimatePresence>
        {isDrawerOpen && (
          <div className="fixed inset-0 z-[80] flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-full max-w-md bg-surface-app border-l border-strong-app h-full flex flex-col shadow-2xl"
              aria-label="Shopping cart"
            >
              <div className="p-5 border-b border-subtle-app flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-bold">Your Selection</h2>
                  <p className="text-xs text-muted-app font-mono-tech mt-0.5">
                    {totalCount} {totalCount === 1 ? 'ITEM' : 'ITEMS'} IN CART
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="p-2 rounded-lg text-secondary-app hover:text-primary-app border border-subtle-app"
                  aria-label="Close cart"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {items.length === 0 ? (
                  <div className="text-center py-16">
                    <ShoppingBag className="w-10 h-10 text-muted-app mx-auto mb-3 opacity-60" />
                    <p className="text-sm text-secondary-app">Your cart is currently empty.</p>
                    <div className="mt-5 flex justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setIsDrawerOpen(false);
                          navigate('/beats');
                        }}
                        className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                      >
                        Explore Beats
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsDrawerOpen(false);
                          navigate('/kits');
                        }}
                        className="px-4 py-2 rounded-xl border border-subtle-app text-xs font-semibold hover:border-violet-500/40"
                      >
                        Browse Kits
                      </button>
                    </div>
                  </div>
                ) : (
                  items.map((item) => (
                    <div
                      key={item.cart_key}
                      className="p-3.5 rounded-xl bg-secondary-app border border-subtle-app flex gap-3.5"
                    >
                      {item.artwork_url ? (
                        <img
                          src={item.artwork_url}
                          alt={item.title}
                          className="w-16 h-16 rounded-lg object-cover border border-subtle-app shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-violet-950/40 shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-primary-app truncate">{item.title}</h3>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.cart_key)}
                            className="text-muted-app hover:text-rose-400 p-0.5"
                            aria-label={`Remove ${item.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="text-xs text-violet-400 font-medium mt-0.5">
                          {item.license_name}
                        </div>
                        <div className="mt-2.5 flex items-center justify-between">
                          {item.item_type === 'kit' ? (
                            <div className="inline-flex items-center gap-2 border border-subtle-app rounded-lg px-2 py-0.5">
                              <button
                                type="button"
                                onClick={() => updateItemQuantity(item.cart_key, item.quantity - 1)}
                                className="text-secondary-app hover:text-primary-app"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-mono-tech text-xs">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateItemQuantity(item.cart_key, item.quantity + 1)}
                                className="text-secondary-app hover:text-primary-app"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono-tech text-[11px] text-muted-app uppercase">
                              {item.is_exclusive ? 'EXCLUSIVE' : '1X LICENSE'}
                            </span>
                          )}
                          <span className="font-mono-tech text-sm font-semibold">
                            {formatRwf(item.unit_price_rwf * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {items.length > 0 && (
                <div className="p-5 border-t border-subtle-app bg-secondary-app space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase font-mono-tech text-muted-app">
                      Estimated Subtotal
                    </span>
                    <span className="font-mono-tech text-lg font-bold text-primary-app">
                      {formatRwf(estimatedSubtotalRwf)}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-app">
                    Prices and license availability are re-verified server-side before checkout.
                  </p>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={clearCart}
                      className="px-3.5 py-2.5 rounded-xl border border-subtle-app text-xs font-medium text-secondary-app hover:text-rose-400"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        navigate('/checkout');
                      }}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-violet-600/25"
                    >
                      <span>Proceed to Checkout</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Persistent Native Audio Mini-Player */}
      <PersistentMiniPlayer />
    </div>
  );
}
