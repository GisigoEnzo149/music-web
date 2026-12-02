import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { StoreDataProvider } from './contexts/StoreDataContext';
import { AudioPlayerProvider } from './contexts/AudioPlayerContext';
import { CartProvider } from './contexts/CartContext';
import { AdminAuthProvider } from './contexts/AdminAuthContext';

import PublicLayout from './components/public/PublicLayout';
import HomePage from './pages/HomePage';
import BeatsPage from './pages/BeatsPage';
import BeatDetailsPage from './pages/BeatDetailsPage';
import KitsPage from './pages/KitsPage';
import KitDetailsPage from './pages/KitDetailsPage';
import BookingsPage from './pages/BookingsPage';
import AboutPage from './pages/AboutPage';
import CheckoutPage from './pages/CheckoutPage';
import InfoPolicyPage from './pages/InfoPolicyPage';

// Lazy-load private Admin Dashboard chunks so public visitors load minimal JS
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'));
const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage'));
const AdminBeatsPage = lazy(() => import('./pages/admin/AdminBeatsPage'));
const AdminKitsPage = lazy(() => import('./pages/admin/AdminKitsPage'));
const AdminBookingsPage = lazy(() => import('./pages/admin/AdminBookingsPage'));
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminCommerceModules').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminPaymentsPage = lazy(() =>
  import('./pages/admin/AdminCommerceModules').then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminCustomersPage = lazy(() =>
  import('./pages/admin/AdminCommerceModules').then((m) => ({ default: m.AdminCustomersPage }))
);
const AdminDeliveriesPage = lazy(() =>
  import('./pages/admin/AdminCommerceModules').then((m) => ({ default: m.AdminDeliveriesPage }))
);
const AdminCategoriesPage = lazy(() =>
  import('./pages/admin/AdminCatalogConfigModules').then((m) => ({ default: m.AdminCategoriesPage }))
);
const AdminLicensesPage = lazy(() =>
  import('./pages/admin/AdminCatalogConfigModules').then((m) => ({ default: m.AdminLicensesPage }))
);
const AdminMediaLibraryPage = lazy(() =>
  import('./pages/admin/AdminCatalogConfigModules').then((m) => ({
    default: m.AdminMediaLibraryPage,
  }))
);
const AdminActivityLogsPage = lazy(() =>
  import('./pages/admin/AdminCatalogConfigModules').then((m) => ({
    default: m.AdminActivityLogsPage,
  }))
);
const AdminSiteContentPage = lazy(() =>
  import('./pages/admin/AdminContentSettingsModules').then((m) => ({
    default: m.AdminSiteContentPage,
  }))
);
const AdminSiteSettingsPage = lazy(() =>
  import('./pages/admin/AdminContentSettingsModules').then((m) => ({
    default: m.AdminSiteSettingsPage,
  }))
);

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <StoreDataProvider>
          <AudioPlayerProvider>
            <CartProvider>
              <AdminAuthProvider>
                <BrowserRouter>
                  <Suspense
                    fallback={
                      <div className="min-h-screen bg-app text-primary-app flex items-center justify-center font-mono-tech text-xs">
                        LOADING A$AP SKY...
                      </div>
                    }
                  >
                    <Routes>
                      {/* Public Immersive Experience */}
                      <Route element={<PublicLayout />}>
                        <Route path="/" element={<HomePage />} />
                        <Route path="/beats" element={<BeatsPage />} />
                        <Route path="/beats/:slug" element={<BeatDetailsPage />} />
                        <Route path="/kits" element={<KitsPage />} />
                        <Route path="/kits/:slug" element={<KitDetailsPage />} />
                        <Route path="/bookings" element={<BookingsPage />} />
                        <Route path="/about" element={<AboutPage />} />
                        <Route path="/checkout" element={<CheckoutPage mode="checkout" />} />
                        <Route path="/order-status" element={<CheckoutPage mode="status" />} />
                        <Route path="/info/:slug" element={<InfoPolicyPage />} />
                      </Route>

                      {/* Private Operational Administration Platform */}
                      <Route path="/admin/login" element={<AdminLoginPage />} />
                      <Route path="/admin" element={<AdminLayout />}>
                        <Route index element={<AdminOverviewPage />} />
                        <Route path="beats" element={<AdminBeatsPage />} />
                        <Route path="kits" element={<AdminKitsPage />} />
                        <Route path="categories" element={<AdminCategoriesPage />} />
                        <Route path="licenses" element={<AdminLicensesPage />} />
                        <Route path="orders" element={<AdminOrdersPage />} />
                        <Route path="payments" element={<AdminPaymentsPage />} />
                        <Route path="bookings" element={<AdminBookingsPage />} />
                        <Route path="customers" element={<AdminCustomersPage />} />
                        <Route path="deliveries" element={<AdminDeliveriesPage />} />
                        <Route path="media" element={<AdminMediaLibraryPage />} />
                        <Route path="content" element={<AdminSiteContentPage />} />
                        <Route path="settings" element={<AdminSiteSettingsPage />} />
                        <Route path="activity" element={<AdminActivityLogsPage />} />
                      </Route>

                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                </BrowserRouter>
              </AdminAuthProvider>
            </CartProvider>
          </AudioPlayerProvider>
        </StoreDataProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
