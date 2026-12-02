import { Route, Routes } from 'react-router-dom'
import { AdminLayout } from './components/AdminLayout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { SiteLayout } from './components/SiteLayout'
import { AuthProvider } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import { PlayerProvider } from './context/PlayerContext'
import { ThemeProvider } from './context/ThemeContext'
import Beats from './pages/Beats'
import Cart from './pages/Cart'
import Home from './pages/Home'
import Kits from './pages/Kits'
import NotFound from './pages/NotFound'
import OrderLookup from './pages/OrderLookup'
import OrderStatus from './pages/OrderStatus'
import Services from './pages/Services'
import AdminAccount from './pages/admin/Account'
import AdminBeats from './pages/admin/Beats'
import AdminDashboard from './pages/admin/Dashboard'
import AdminInquiries from './pages/admin/Inquiries'
import AdminKits from './pages/admin/Kits'
import AdminLogin from './pages/admin/Login'
import AdminOrders from './pages/admin/Orders'
import AdminServices from './pages/admin/Services'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CartProvider>
          <PlayerProvider>
            <Routes>
              {/* Public storefront */}
              <Route element={<SiteLayout />}>
                <Route index element={<Home />} />
                <Route path="beats" element={<Beats />} />
                <Route path="kits" element={<Kits />} />
                <Route path="services" element={<Services />} />
                <Route path="cart" element={<Cart />} />
                <Route path="orders" element={<OrderLookup />} />
                <Route path="orders/:orderNumber" element={<OrderStatus />} />
                <Route path="*" element={<NotFound />} />
              </Route>

              {/* Admin area */}
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route path="/admin" element={<ProtectedRoute />}>
                <Route element={<AdminLayout />}>
                  <Route index element={<AdminDashboard />} />
                  <Route path="beats" element={<AdminBeats />} />
                  <Route path="kits" element={<AdminKits />} />
                  <Route path="services" element={<AdminServices />} />
                  <Route path="orders" element={<AdminOrders />} />
                  <Route path="inquiries" element={<AdminInquiries />} />
                  <Route path="account" element={<AdminAccount />} />
                </Route>
              </Route>
            </Routes>
          </PlayerProvider>
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
