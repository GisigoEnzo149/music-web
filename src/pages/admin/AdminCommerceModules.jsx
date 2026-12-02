import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Eye,
  Mail,
  RotateCw,
  Ban,
  ShieldAlert,
  X,
  RefreshCcw,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTime, formatRwf } from '../../lib/formatters';

// ============================================================================
// 1. ADMIN ORDERS MODULE
// ============================================================================
export function AdminOrdersPage() {
  const { adminFetch } = useAdminAuth();
  const { notify } = useToast();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [emailHtmlPreview, setEmailHtmlPreview] = useState(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch('/api/admin-manage?resource=orders');
      setOrders(data || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.payment_status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          o.order_ref?.toLowerCase().includes(q) ||
          o.customer_name?.toLowerCase().includes(q) ||
          o.customer_email?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const handlePreviewEmail = async (orderId) => {
    try {
      const res = await adminFetch('/api/admin-manage?resource=deliveries', {
        method: 'POST',
        body: JSON.stringify({ action: 'preview_order_email', order_id: orderId }),
      });
      setEmailHtmlPreview(res.html);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Customer Orders</h2>
        <p className="text-xs text-secondary-app mt-0.5">
          Immutable product & license snapshots. Unverified payments can never be manually marked successful.
        </p>
      </div>

      <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-muted-app absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order reference, customer, or email..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
        >
          <option value="all">All Payment Statuses</option>
          <option value="Successful">Successful</option>
          <option value="Pending">Pending</option>
          <option value="Failed">Failed</option>
          <option value="Cancelled">Cancelled</option>
          <option value="Refunded">Refunded</option>
        </select>
      </div>

      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        {loading ? (
          <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING ORDERS...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-secondary-app">No orders match your filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3.5 px-4">Order Ref</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Items</th>
                  <th className="py-3.5 px-4">Total</th>
                  <th className="py-3.5 px-4">Method & Payment</th>
                  <th className="py-3.5 px-4">Delivery</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-elevated-app/50">
                    <td className="py-3.5 px-4 font-mono-tech font-bold">{o.order_ref}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold">{o.customer_name}</div>
                      <div className="text-muted-app">{o.customer_email}</div>
                    </td>
                    <td className="py-3.5 px-4">{(o.items || []).length} item(s)</td>
                    <td className="py-3.5 px-4 font-mono-tech font-bold">
                      {formatRwf(o.total_rwf, o.currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div>{o.payment_method}</div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded font-mono-tech text-[10px] uppercase ${
                          o.payment_status === 'Successful'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : o.payment_status === 'Pending'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {o.payment_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech text-[11px]">{o.delivery_status}</td>
                    <td className="py-3.5 px-4 font-mono-tech text-muted-app">
                      {formatDateTime(o.created_at)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(o)}
                          className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                          title="Inspect Order"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePreviewEmail(o.id)}
                          className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                          title="Preview HTML Delivery Email"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface-app border border-strong-app rounded-3xl max-w-2xl w-full p-6 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-subtle-app pb-4">
              <div>
                <div className="font-mono-tech text-xs text-violet-400">ORDER SNAPSHOT</div>
                <h3 className="font-display text-xl font-bold">{selectedOrder.order_ref}</h3>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-secondary-app p-4 rounded-2xl border border-subtle-app">
              <div>
                <span className="text-muted-app block">Customer</span>
                <strong>{selectedOrder.customer_name}</strong> ({selectedOrder.customer_country})
              </div>
              <div>
                <span className="text-muted-app block">Email & Phone</span>
                <strong>{selectedOrder.customer_email}</strong> {selectedOrder.customer_phone}
              </div>
              <div>
                <span className="text-muted-app block">Payment Status</span>
                <strong>{selectedOrder.payment_status}</strong> ({selectedOrder.payment_method})
              </div>
              <div>
                <span className="text-muted-app block">Delivery Status</span>
                <strong>{selectedOrder.delivery_status}</strong>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="font-mono-tech text-xs uppercase text-muted-app">Purchased Line Items</div>
              {(selectedOrder.items || []).map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-secondary-app border border-subtle-app flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-sm">{item.product_title_snapshot}</div>
                    <div className="text-violet-400">
                      {item.license_name_snapshot} &times; {item.quantity}
                    </div>
                  </div>
                  <div className="font-mono-tech font-bold">{formatRwf(item.line_total_rwf)}</div>
                </div>
              ))}
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-subtle-app">
              <span className="text-xs text-muted-app">Subtotal: {formatRwf(selectedOrder.subtotal_rwf)}</span>
              <span className="font-mono-tech text-lg font-bold">
                Total: {formatRwf(selectedOrder.total_rwf)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* HTML Email Preview Modal */}
      {emailHtmlPreview && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-app border border-strong-app rounded-3xl max-w-2xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-xs text-violet-400 uppercase">
                Rendered Purchase Email Template
              </span>
              <button type="button" onClick={() => setEmailHtmlPreview(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <iframe
              title="Email HTML Preview"
              srcDoc={emailHtmlPreview}
              className="w-full h-[460px] rounded-2xl border border-subtle-app bg-[#070708]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. ADMIN PAYMENTS MODULE
// ============================================================================
export function AdminPaymentsPage() {
  const { adminFetch } = useAdminAuth();
  const { notify } = useToast();

  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [inspectPayment, setInspectPayment] = useState(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch('/api/admin-manage?resource=payments');
      setPayments(data || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleProviderAction = async (action, txRef) => {
    try {
      await adminFetch('/api/payments-webhook', {
        method: 'POST',
        body: JSON.stringify({ action, tx_ref: txRef }),
      });
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const filtered = payments.filter((p) => statusFilter === 'all' || p.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Payment Transactions</h2>
          <p className="text-xs text-secondary-app mt-0.5">
            Server-side verification ledger. Payment secrets are never exposed in administrative responses.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-surface-app border border-subtle-app text-xs self-start"
        >
          <option value="all">All Statuses</option>
          <option value="Successful">Successful</option>
          <option value="Pending">Pending</option>
          <option value="Failed">Failed</option>
          <option value="Cancelled">Cancelled</option>
          <option value="Refunded">Refunded</option>
        </select>
      </div>

      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        {loading ? (
          <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING LEDGER...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-secondary-app">No payment transactions recorded.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3.5 px-4">Transaction Ref</th>
                  <th className="py-3.5 px-4">Order</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Method</th>
                  <th className="py-3.5 px-4">Amount</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4 text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-elevated-app/50">
                    <td className="py-3.5 px-4 font-mono-tech font-semibold">{p.tx_ref}</td>
                    <td className="py-3.5 px-4 font-mono-tech text-violet-400">{p.order_ref}</td>
                    <td className="py-3.5 px-4">
                      <div>{p.customer_name}</div>
                      <div className="text-muted-app">{p.customer_email}</div>
                    </td>
                    <td className="py-3.5 px-4">{p.method}</td>
                    <td className="py-3.5 px-4 font-mono-tech font-bold">
                      {formatRwf(p.amount_rwf, p.currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-mono-tech text-[10px] uppercase ${
                          p.status === 'Successful'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : p.status === 'Pending'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech text-muted-app">
                      {formatDateTime(p.created_at)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectPayment(p)}
                          className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                          title="Inspect Verification Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleProviderAction('reverify', p.tx_ref)}
                          className="p-1.5 rounded-lg border border-subtle-app hover:border-violet-500/40"
                          title="Query Gateway Status"
                        >
                          <RefreshCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {inspectPayment && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-app border border-strong-app rounded-3xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">{inspectPayment.tx_ref}</h3>
              <button type="button" onClick={() => setInspectPayment(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs space-y-2 font-mono-tech bg-secondary-app p-4 rounded-xl border border-subtle-app">
              <div>Provider: {inspectPayment.provider_name || 'N/A'}</div>
              <div>Provider Ref: {inspectPayment.provider_tx_ref || 'None'}</div>
              <div>Status: {inspectPayment.status}</div>
              <pre className="whitespace-pre-wrap text-[11px] text-secondary-app pt-2 border-t border-subtle-app">
                {JSON.stringify(inspectPayment.verification_details || {}, null, 2)}
              </pre>
            </div>
            {inspectPayment.status === 'Successful' && (
              <button
                type="button"
                onClick={() => handleProviderAction('refund', inspectPayment.tx_ref)}
                className="w-full py-2.5 rounded-xl bg-rose-600/20 text-rose-300 border border-rose-500/35 text-xs font-semibold"
              >
                Initiate Provider Refund
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. ADMIN CUSTOMERS MODULE (Derived from Orders & Bookings — No Public Accounts)
// ============================================================================
export function AdminCustomersPage() {
  const { adminFetch } = useAdminAuth();
  const { notify } = useToast();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    adminFetch('/api/admin-manage?resource=customers')
      .then((res) => setCustomers(res || []))
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [adminFetch, notify]);

  const filtered = customers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Customer Directory</h2>
        <p className="text-xs text-secondary-app mt-0.5">
          Automatically compiled from legitimate guest orders and studio booking records.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-muted-app absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer name or email..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-surface-app border border-subtle-app text-xs"
        />
      </div>

      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        {loading ? (
          <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING RECORDS...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-secondary-app">No customer records yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Contact</th>
                  <th className="py-3.5 px-4">Orders</th>
                  <th className="py-3.5 px-4">Bookings</th>
                  <th className="py-3.5 px-4">Verified Spend</th>
                  <th className="py-3.5 px-4">Last Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((c) => (
                  <tr key={c.email} className="hover:bg-elevated-app/50">
                    <td className="py-3.5 px-4 font-bold">{c.name}</td>
                    <td className="py-3.5 px-4">
                      <div>{c.email}</div>
                      {c.phone && <div className="font-mono-tech text-muted-app">{c.phone}</div>}
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech">{c.orders.length}</td>
                    <td className="py-3.5 px-4 font-mono-tech">{c.bookings.length}</td>
                    <td className="py-3.5 px-4 font-mono-tech font-bold text-emerald-400">
                      {formatRwf(c.verified_spend_rwf)}
                    </td>
                    <td className="py-3.5 px-4 font-mono-tech text-muted-app">
                      {formatDateTime(c.last_activity_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 4. ADMIN EMAIL & DIGITAL DELIVERY MODULE
// ============================================================================
export function AdminDeliveriesPage() {
  const { adminFetch } = useAdminAuth();
  const { notify } = useToast();

  const [emails, setEmails] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [integrations, setIntegrations] = useState(null);
  const [loading, setLoading] = useState(true);
  const [previewHtml, setPreviewHtml] = useState(null);

  const loadDeliveries = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetch('/api/admin-manage?resource=deliveries');
      setEmails(data.emails || []);
      setTokens(data.tokens || []);
      setIntegrations(data.integrations || null);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, notify]);

  useEffect(() => {
    loadDeliveries();
  }, [loadDeliveries]);

  const handleAction = async (action, payload) => {
    try {
      await adminFetch('/api/admin-manage?resource=deliveries', {
        method: 'POST',
        body: JSON.stringify({ action, ...payload }),
      });
      notify('Delivery operation processed.', 'success');
      await loadDeliveries();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold">Email & Digital Delivery Control</h2>
        <p className="text-xs text-secondary-app mt-0.5">
          Audit transactional emails, inspect delivery errors honestly, and reissue or revoke time-limited private download tokens.
        </p>
      </div>

      {integrations && !integrations.email_service_configured && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs text-secondary-app">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong>Transactional Email Status:</strong> {integrations.active_email_provider}. Outbound emails are honestly logged as <code>Blocked — SMTP Not Configured</code> rather than falsely reporting delivery success.
          </span>
        </div>
      )}

      {/* Transactional Emails Table */}
      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        <div className="p-4 border-b border-subtle-app font-bold text-sm">Email Delivery Attempts</div>
        {loading ? (
          <div className="p-10 text-center font-mono-tech text-xs text-muted-app">LOADING...</div>
        ) : emails.length === 0 ? (
          <div className="p-10 text-center text-xs text-secondary-app">No email attempts recorded.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Attempts</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {emails.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 px-4 font-mono-tech">{e.order_ref || '—'}</td>
                    <td className="py-3 px-4">{e.recipient_email}</td>
                    <td className="py-3 px-4">{e.email_type}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-mono-tech text-[10px] ${
                          e.status === 'Sent'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {e.status}
                      </span>
                      {e.error_details && (
                        <div className="text-[11px] text-muted-app mt-1 max-w-xs truncate" title={e.error_details}>
                          {e.error_details}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono-tech">{e.attempts}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex gap-1.5">
                        {e.html_body && (
                          <button
                            type="button"
                            onClick={() => setPreviewHtml(e.html_body)}
                            className="p-1.5 rounded-lg border border-subtle-app"
                            title="View Email HTML"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAction('resend_email', { email_id: e.id })}
                          className="px-2.5 py-1 rounded-lg bg-violet-600/20 text-violet-300 font-semibold inline-flex items-center gap-1"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>Resend</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Private Download Authorizations */}
      <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
        <div className="p-4 border-b border-subtle-app font-bold text-sm">
          Secure Download Tokens (Private Vault Access)
        </div>
        {tokens.length === 0 ? (
          <div className="p-10 text-center text-xs text-secondary-app">
            Download authorizations are automatically generated when order payments are verified.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                  <th className="py-3 px-4">Asset</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Downloads</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {tokens.map((t) => (
                  <tr key={t.id}>
                    <td className="py-3 px-4 font-semibold">{t.file_label}</td>
                    <td className="py-3 px-4">{t.customer_email}</td>
                    <td className="py-3 px-4 font-mono-tech">
                      {t.download_count} / {t.max_downloads}
                    </td>
                    <td className="py-3 px-4 font-mono-tech text-muted-app">
                      {formatDateTime(t.expires_at)}
                    </td>
                    <td className="py-3 px-4">
                      {t.is_revoked ? (
                        <span className="text-rose-400 font-mono-tech text-[10px] uppercase">Revoked</span>
                      ) : (
                        <span className="text-emerald-400 font-mono-tech text-[10px] uppercase">Active</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAction('reissue_token', { token_id: t.id })}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 font-semibold"
                        >
                          Reissue
                        </button>
                        {!t.is_revoked && (
                          <button
                            type="button"
                            onClick={() => handleAction('revoke_token', { token_id: t.id })}
                            className="px-2.5 py-1 rounded-lg bg-rose-600/20 text-rose-300 font-semibold inline-flex items-center gap-1"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewHtml && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-app border border-strong-app rounded-3xl max-w-2xl w-full p-5 space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-mono-tech text-xs text-violet-400">EMAIL CONTENT</span>
              <button type="button" onClick={() => setPreviewHtml(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <iframe
              title="Email Preview"
              srcDoc={previewHtml}
              className="w-full h-96 rounded-xl border border-subtle-app bg-[#070708]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
