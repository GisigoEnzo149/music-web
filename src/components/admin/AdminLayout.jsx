import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Music,
  Package,
  Tags,
  FileBadge,
  ShoppingCart,
  CreditCard,
  Calendar,
  Users,
  MailCheck,
  FolderOpen,
  LayoutTemplate,
  Settings,
  Activity,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Disc3,
  ExternalLink,
  KeyRound,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { updatePageMeta } from '../../lib/formatters';

const SIDEBAR_LINKS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/beats', label: 'Beats', icon: Music },
  { to: '/admin/kits', label: 'Sound Kits', icon: Package },
  { to: '/admin/categories', label: 'Categories', icon: Tags },
  { to: '/admin/licenses', label: 'Licenses', icon: FileBadge },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingCart },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/bookings', label: 'Bookings', icon: Calendar },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/deliveries', label: 'Email & Delivery', icon: MailCheck },
  { to: '/admin/media', label: 'Media Library', icon: FolderOpen },
  { to: '/admin/content', label: 'Site Content', icon: LayoutTemplate },
  { to: '/admin/settings', label: 'Site Settings', icon: Settings },
  { to: '/admin/activity', label: 'Activity Logs', icon: Activity },
];

export default function AdminLayout() {
  const { admin, loading, logout, changePassword } = useAdminAuth();
  const { theme, toggleTheme } = useTheme();
  const { notify } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Forced password change state on initial login
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  useEffect(() => {
    updatePageMeta({ title: 'Admin Console', noindex: true });
    setMobileOpen(false);
  }, [location.pathname]);

  if (loading) {
    return (
      <div className="min-h-screen bg-app text-primary-app flex items-center justify-center font-mono-tech text-xs">
        VERIFYING ADMINISTRATOR SESSION...
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/admin/login" replace />;
  }

  // Enforce mandatory password change after first login with initial '@321' password
  if (admin.must_change_password) {
    const handleForcePasswordSubmit = async (e) => {
      e.preventDefault();
      setPwdError(null);
      if (newPwd.length < 6) {
        setPwdError('New password must be at least 6 characters.');
        return;
      }
      if (newPwd !== confirmPwd) {
        setPwdError('New password and confirmation do not match.');
        return;
      }
      setPwdSaving(true);
      try {
        await changePassword({ currentPassword: currPwd, newPassword: newPwd });
        notify('Administrator password updated. Full console unlocked.', 'success');
      } catch (err) {
        setPwdError(err.message);
      } finally {
        setPwdSaving(false);
      }
    };

    return (
      <div className="min-h-screen bg-app text-primary-app flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-surface-app border border-strong-app p-7 sm:p-8 shadow-2xl space-y-5">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <div className="font-mono-tech text-xs uppercase text-amber-400">
              SECURITY REQUIREMENT // FIRST LOGIN
            </div>
            <h1 className="font-display text-2xl font-bold mt-1">Update Administrator Password</h1>
            <p className="text-xs text-secondary-app mt-1.5 leading-relaxed">
              Before managing products, orders, or bookings, you must replace the initial bootstrap password with a private password. Your new hashed password will persist across restarts and deployments.
            </p>
          </div>

          {pwdError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
              {pwdError}
            </div>
          )}

          <form onSubmit={handleForcePasswordSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Current Password</label>
              <input
                type="password"
                value={currPwd}
                onChange={(e) => setCurrPwd(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">New Password (min 6 chars)</label>
              <input
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Confirm New Password</label>
              <input
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={logout}
                className="px-4 py-2.5 rounded-xl border border-subtle-app text-xs font-semibold text-secondary-app"
              >
                Sign Out
              </button>
              <button
                type="submit"
                disabled={pwdSaving}
                className="flex-1 py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
              >
                {pwdSaving ? 'Updating...' : 'Save Password & Unlock Console'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const currentNav =
    SIDEBAR_LINKS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    ) || SIDEBAR_LINKS[0];

  const renderSidebarContent = (isMobile = false) => (
    <div className="h-full flex flex-col bg-secondary-app border-r border-subtle-app">
      {/* Brand Mark */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-subtle-app shrink-0">
        <Link to="/admin" className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
            <Disc3 className="w-4 h-4" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="truncate">
              <span className="font-display font-extrabold text-base">A$AP SKY</span>
              <span className="block font-mono-tech text-[10px] text-violet-400">ADMIN OS</span>
            </div>
          )}
        </Link>
        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="p-1.5 rounded-lg text-muted-app hover:text-primary-app border border-subtle-app"
            aria-label="Toggle sidebar width"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {SIDEBAR_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                  isActive
                    ? 'bg-violet-600 text-white shadow-md shadow-violet-600/20'
                    : 'text-secondary-app hover:bg-elevated-app hover:text-primary-app'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Logout */}
      <div className="p-3 border-t border-subtle-app shrink-0">
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/admin/login');
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-app text-primary-app flex">
      {/* Desktop Permanent Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="fixed inset-y-0 left-0 w-inherit" style={{ width: collapsed ? '5rem' : '16rem' }}>
          {renderSidebarContent(false)}
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Operational Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 sticky top-0 z-30 glass-panel border-b border-subtle-app px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-subtle-app text-secondary-app"
              aria-label="Open navigation drawer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div className="min-w-0">
              <div className="font-mono-tech text-[10px] uppercase tracking-wider text-muted-app">
                A$AP SKY / {currentNav.label.toUpperCase()}
              </div>
              <h1 className="text-sm sm:text-base font-bold truncate">{currentNav.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/"
              target="_blank"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-subtle-app text-xs text-secondary-app hover:text-primary-app"
            >
              <span>View Storefront</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-subtle-app text-secondary-app hover:text-primary-app"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="px-3 py-1.5 rounded-lg bg-surface-app border border-subtle-app text-xs font-mono-tech">
              {admin.username}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
