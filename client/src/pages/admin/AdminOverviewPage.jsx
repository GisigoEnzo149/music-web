import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Music,
  Package,
  ShoppingCart,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Calendar,
  ArrowUpRight,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { formatDateShort, formatDateTime, formatRwf } from '../../lib/formatters';

export default function AdminOverviewPage() {
  const { adminFetch } = useAdminAuth();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch(`/api/admin-manage?resource=overview&days=${days}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [adminFetch, days]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-surface-app border border-subtle-app animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-sm">
        {error}
      </div>
    );
  }

  const stats = data?.stats || {};
  const series = data?.series || [];
  const maxRev = Math.max(...series.map((s) => s.verified_revenue), 1);
  const maxActivity = Math.max(...series.map((s) => s.orders + s.bookings), 1);

  return (
    <div className="space-y-8">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">Operations Overview</h2>
          <p className="text-xs sm:text-sm text-secondary-app mt-1">
            Real-time metrics derived strictly from persistent database records. Revenue counts verified successful payments only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            aria-label="Date window"
            className="px-3 py-2 rounded-xl bg-surface-app border border-subtle-app text-xs font-mono-tech"
          >
            <option value={7}>Last 7 Days</option>
            <option value={14}>Last 14 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>

          <Link
            to="/admin/beats?mode=create"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Beat</span>
          </Link>
          <Link
            to="/admin/kits?mode=create"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-app border border-subtle-app hover:border-violet-500/40 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Kit</span>
          </Link>
          <Link
            to="/admin/content"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-app border border-subtle-app hover:border-violet-500/40 text-xs font-semibold"
          >
            <span>Edit Homepage</span>
          </Link>
        </div>
      </div>

      {/* Integration Readiness Alert Banner */}
      {data?.integrations && (!data.integrations.payment_gateway_configured || !data.integrations.email_service_configured) && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs text-secondary-app">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold text-primary-app">External Provider Status</div>
            <div>
              Payment Gateway: <strong>{data.integrations.active_payment_provider}</strong> • Email Service:{' '}
              <strong>{data.integrations.active_email_provider}</strong>. Unverified payments are excluded from revenue.
            </div>
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-surface-app border border-subtle-app">
          <div className="flex items-center justify-between text-muted-app">
            <span className="font-mono-tech text-[11px] uppercase">Verified Revenue</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono-tech text-2xl font-bold mt-2 text-emerald-400">
            {formatRwf(stats.verified_revenue_rwf)}
          </div>
          <div className="text-xs text-muted-app mt-1">
            {stats.successful_payments} verified payment(s)
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-surface-app border border-subtle-app">
          <div className="flex items-center justify-between text-muted-app">
            <span className="font-mono-tech text-[11px] uppercase">Pending Payments</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-mono-tech text-2xl font-bold mt-2 text-amber-300">
            {formatRwf(stats.pending_amount_rwf)}
          </div>
          <div className="text-xs text-muted-app mt-1">
            {stats.pending_payments} awaiting verification (excluded from revenue)
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-surface-app border border-subtle-app">
          <div className="flex items-center justify-between text-muted-app">
            <span className="font-mono-tech text-[11px] uppercase">Beat Catalog</span>
            <Music className="w-4 h-4 text-violet-400" />
          </div>
          <div className="font-mono-tech text-2xl font-bold mt-2">{stats.total_beats}</div>
          <div className="text-xs text-muted-app mt-1">
            {stats.published_beats} published • {stats.draft_beats} draft
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-surface-app border border-subtle-app">
          <div className="flex items-center justify-between text-muted-app">
            <span className="font-mono-tech text-[11px] uppercase">Sound Kits</span>
            <Package className="w-4 h-4 text-violet-400" />
          </div>
          <div className="font-mono-tech text-2xl font-bold mt-2">{stats.total_kits}</div>
          <div className="text-xs text-muted-app mt-1">
            {stats.published_kits} published in Sound Library
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-secondary-app border border-subtle-app flex items-center justify-between">
          <div>
            <div className="font-mono-tech text-[10px] uppercase text-muted-app">Total Orders</div>
            <div className="font-mono-tech text-xl font-bold mt-0.5">{stats.total_orders}</div>
          </div>
          <ShoppingCart className="w-5 h-5 text-violet-400" />
        </div>

        <div className="p-4 rounded-2xl bg-secondary-app border border-subtle-app flex items-center justify-between">
          <div>
            <div className="font-mono-tech text-[10px] uppercase text-muted-app">Pending Bookings</div>
            <div className="font-mono-tech text-xl font-bold mt-0.5">{stats.pending_bookings}</div>
          </div>
          <Calendar className="w-5 h-5 text-amber-400" />
        </div>

        <div className="p-4 rounded-2xl bg-secondary-app border border-subtle-app flex items-center justify-between">
          <div>
            <div className="font-mono-tech text-[10px] uppercase text-muted-app">Orders ({days}d)</div>
            <div className="font-mono-tech text-xl font-bold mt-0.5">{stats.window_orders}</div>
          </div>
          <ArrowUpRight className="w-5 h-5 text-violet-400" />
        </div>

        <div className="p-4 rounded-2xl bg-secondary-app border border-subtle-app flex items-center justify-between">
          <div>
            <div className="font-mono-tech text-[10px] uppercase text-muted-app">Blocked / Failed Emails</div>
            <div className="font-mono-tech text-xl font-bold mt-0.5">{stats.failed_deliveries}</div>
          </div>
          <AlertTriangle className="w-5 h-5 text-rose-400" />
        </div>
      </div>

      {/* Charts: Verified Revenue & Orders/Bookings Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">Verified Revenue Over Time</h3>
              <p className="text-xs text-muted-app">Daily verified RWF settlements</p>
            </div>
            <span className="font-mono-tech text-xs text-emerald-400">RWF</span>
          </div>
          <div className="h-44 flex items-end gap-2 pt-4">
            {series.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <div
                  title={`${d.date}: ${formatRwf(d.verified_revenue)}`}
                  style={{
                    height: `${Math.max(6, Math.round((d.verified_revenue / maxRev) * 100))}%`,
                  }}
                  className={`w-full rounded-t-md transition-all ${
                    d.verified_revenue > 0 ? 'bg-emerald-500' : 'bg-elevated-app'
                  }`}
                />
                <span className="font-mono-tech text-[9px] text-muted-app hidden sm:block">
                  {d.date.slice(5)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">Orders & Studio Bookings Activity</h3>
              <p className="text-xs text-muted-app">Daily volume across commerce & studio</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono-tech">
              <span className="text-violet-400">■ Orders</span>
              <span className="text-amber-400">■ Bookings</span>
            </div>
          </div>
          <div className="h-44 flex items-end gap-2 pt-4">
            {series.map((d) => {
              const ordH = Math.round((d.orders / maxActivity) * 85);
              const bkH = Math.round((d.bookings / maxActivity) * 85);
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <div className="w-full flex items-end gap-0.5 h-full">
                    <div
                      title={`${d.date}: ${d.orders} orders`}
                      style={{ height: `${Math.max(5, ordH)}%` }}
                      className={`flex-1 rounded-t ${d.orders > 0 ? 'bg-violet-500' : 'bg-elevated-app'}`}
                    />
                    <div
                      title={`${d.date}: ${d.bookings} bookings`}
                      style={{ height: `${Math.max(5, bkH)}%` }}
                      className={`flex-1 rounded-t ${d.bookings > 0 ? 'bg-amber-400' : 'bg-elevated-app'}`}
                    />
                  </div>
                  <span className="font-mono-tech text-[9px] text-muted-app hidden sm:block">
                    {d.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Orders, Bookings & Activity Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Recent Orders</h3>
            <Link to="/admin/orders" className="text-xs text-violet-400 hover:underline">
              View All
            </Link>
          </div>
          {(data?.recent_orders || []).length === 0 ? (
            <p className="text-xs text-muted-app py-4">No customer orders recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recent_orders.map((o) => (
                <div
                  key={o.id}
                  className="p-3 rounded-xl bg-secondary-app border border-subtle-app flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono-tech font-bold truncate">{o.order_ref}</div>
                    <div className="text-muted-app truncate">{o.customer_name}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tech font-semibold">{formatRwf(o.total_rwf)}</div>
                    <span
                      className={`text-[10px] font-mono-tech uppercase ${
                        o.payment_status === 'Successful' ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {o.payment_status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Recent Studio Bookings</h3>
            <Link to="/admin/bookings" className="text-xs text-violet-400 hover:underline">
              Manage
            </Link>
          </div>
          {(data?.recent_bookings || []).length === 0 ? (
            <p className="text-xs text-muted-app py-4">No studio booking requests yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recent_bookings.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-xl bg-secondary-app border border-subtle-app flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{b.customer_name}</div>
                    <div className="text-muted-app font-mono-tech">
                      {b.service_name} • {b.preferred_date}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-elevated-app font-mono-tech text-[10px] uppercase">
                    {b.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Recent Audit Activity</h3>
            <Link to="/admin/activity" className="text-xs text-violet-400 hover:underline">
              Full Log
            </Link>
          </div>
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {(data?.recent_activity || []).map((log) => (
              <div key={log.id} className="text-xs border-b border-subtle-app pb-2">
                <div className="font-medium text-primary-app">{log.action}</div>
                <div className="font-mono-tech text-[10px] text-muted-app mt-0.5">
                  {log.admin_username} • {formatDateTime(log.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recently Added Products */}
      <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
        <h3 className="text-sm font-bold">Recently Added Catalog Products</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(data?.recent_products || []).map((p) => (
            <div
              key={`${p.product_type}-${p.id}`}
              className="p-3 rounded-xl bg-secondary-app border border-subtle-app flex items-center gap-3"
            >
              {p.artwork_url ? (
                <img
                  src={p.artwork_url}
                  alt={p.title}
                  className="w-12 h-12 rounded-lg object-cover border border-subtle-app shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-violet-950/40 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold truncate">{p.title}</div>
                <div className="font-mono-tech text-[10px] text-violet-400">
                  {p.product_type} • {formatRwf(p.price_rwf)}
                </div>
                <div className="text-[10px] text-muted-app">{formatDateShort(p.created_at)}</div>
              </div>
              <span className="font-mono-tech text-[10px] uppercase px-2 py-0.5 rounded bg-elevated-app">
                {p.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
