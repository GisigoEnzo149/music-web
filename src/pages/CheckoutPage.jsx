import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  CreditCard,
  Smartphone,
  AlertTriangle,
  Download,
  CheckCircle2,
  Clock,
  Lock,
  ArrowLeft,
} from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { formatDateTime, formatRwf, updatePageMeta } from '../lib/formatters';

const PAYMENT_METHODS = [
  {
    id: 'MTN Mobile Money',
    label: 'MTN Mobile Money',
    badge: 'MoMo Rwanda',
    icon: Smartphone,
    description: 'Pay in RWF with MTN MoMo push authorization.',
  },
  {
    id: 'Airtel Money',
    label: 'Airtel Money',
    badge: 'Airtel Rwanda',
    icon: Smartphone,
    description: 'Pay in RWF via Airtel Money Rwanda.',
  },
  {
    id: 'Visa',
    label: 'Visa Card',
    badge: '3D Secure',
    icon: CreditCard,
    description: 'International & local Rwanda Visa debit/credit cards.',
  },
  {
    id: 'Mastercard',
    label: 'Mastercard',
    badge: '3D Secure',
    icon: CreditCard,
    description: 'International & local Mastercard payments.',
  },
];

export default function CheckoutPage({ mode = 'checkout' }) {
  const { items, clearCart } = useCart();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Secure Order Status Mode (/order-status?ref=...&token=...)
  const orderRefParam = searchParams.get('ref');
  const accessTokenParam = searchParams.get('token');

  const [orderLookup, setOrderLookup] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(mode === 'status');
  const [lookupError, setLookupError] = useState(null);

  // Checkout validation state
  const [validatedSummary, setValidatedSummary] = useState(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState(null);

  const [customer, setCustomer] = useState({
    full_name: '',
    email: '',
    country: 'Rwanda',
    phone: '',
  });
  const [paymentMethod, setPaymentMethod] = useState('MTN Mobile Money');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    updatePageMeta({
      title: mode === 'status' ? 'Secure Order Status' : 'Guest Checkout',
      noindex: true,
    });
  }, [mode]);

  // Fetch secure order status if in status mode
  useEffect(() => {
    if (mode !== 'status') return;
    if (!orderRefParam || !accessTokenParam) {
      setLookupError('Missing order reference or secure access token.');
      setLookupLoading(false);
      return;
    }

    setLookupLoading(true);
    fetch(
      `/api/checkout?order_ref=${encodeURIComponent(orderRefParam)}&access_token=${encodeURIComponent(
        accessTokenParam
      )}`
    )
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Unable to load order.');
        setOrderLookup(data);
      })
      .catch((err) => setLookupError(err.message))
      .finally(() => setLookupLoading(false));
  }, [mode, orderRefParam, accessTokenParam]);

  // Revalidate cart prices & availability server-side on mount/change
  useEffect(() => {
    if (mode !== 'checkout' || items.length === 0) {
      setValidatedSummary(null);
      return;
    }

    let active = true;
    setValidating(true);
    setValidationError(null);

    fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'validate', items }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Cart validation failed.');
        if (active) setValidatedSummary(data);
      })
      .catch((err) => {
        if (active) setValidationError(err.message);
      })
      .finally(() => {
        if (active) setValidating(false);
      });

    return () => {
      active = false;
    };
  }, [mode, items]);

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!customer.full_name.trim()) errs.full_name = 'Full name is required.';
    if (!customer.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) {
      errs.email = 'A valid email is mandatory for digital license and file delivery.';
    }
    if (!customer.country.trim()) errs.country = 'Country is required.';
    if (
      (paymentMethod === 'MTN Mobile Money' || paymentMethod === 'Airtel Money') &&
      !customer.phone.trim()
    ) {
      errs.phone = 'Phone number is required for Mobile Money authorization.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_order',
          items,
          customer,
          payment_method: paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order creation failed.');

      clearCart();
      notify(`Order ${data.order_ref} created.`, 'info');
      navigate(
        `/order-status?ref=${encodeURIComponent(data.order_ref)}&token=${encodeURIComponent(
          data.access_token
        )}`
      );
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // RENDER SECURE ORDER STATUS SCREEN
  if (mode === 'status') {
    if (lookupLoading) {
      return (
        <div className="max-w-3xl mx-auto px-4 py-20">
          <div className="h-72 rounded-3xl bg-surface-app border border-subtle-app animate-pulse" />
        </div>
      );
    }

    if (lookupError || !orderLookup) {
      return (
        <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
          <h1 className="font-display text-2xl font-bold">Order Status Unavailable</h1>
          <p className="text-sm text-secondary-app">{lookupError}</p>
          <Link
            to="/beats"
            className="inline-block px-5 py-2.5 rounded-full bg-violet-600 text-white text-xs font-semibold"
          >
            Return to Store
          </Link>
        </div>
      );
    }

    const { order, items: orderItems, downloads, integrations } = orderLookup;
    const isPaid = order.payment_status === 'Successful';

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8">
        <div className="p-6 sm:p-8 rounded-3xl bg-surface-app border border-strong-app space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-subtle-app pb-6">
            <div>
              <div className="font-mono-tech text-xs uppercase tracking-widest text-violet-400">
                SECURE GUEST ORDER RECORD
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold mt-1">
                {order.order_ref}
              </h1>
              <div className="text-xs text-muted-app mt-1 font-mono-tech">
                Created {formatDateTime(order.created_at)} • Delivery Email: {order.customer_email}
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <span
                className={`px-3.5 py-1 rounded-full font-mono-tech text-xs font-semibold uppercase ${
                  isPaid
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                }`}
              >
                {isPaid ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified Paid
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Payment {order.payment_status}
                  </span>
                )}
              </span>
              <span className="text-xs text-muted-app font-mono-tech">{order.payment_method}</span>
            </div>
          </div>

          {/* Honest Gateway Verification Notice when Pending */}
          {!isPaid && (
            <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-secondary-app leading-relaxed space-y-1">
                <div className="font-bold text-primary-app">
                  Payment Verification Required Before Digital Delivery
                </div>
                <p>
                  {integrations?.payment_gateway_configured
                    ? 'We are awaiting authenticated payment webhook confirmation from the gateway. Refresh once your transaction completes.'
                    : 'External Rwanda payment provider API credentials (Flutterwave / DPO Pay for Visa, Mastercard, MTN Mobile Money, and Airtel Money) are not configured in this environment. Per security policy, payment success is never simulated and private master/ZIP downloads remain locked until verified.'}
                </p>
              </div>
            </div>
          )}

          {/* Order Items & Authorized Downloads */}
          <div className="space-y-3">
            <h2 className="font-mono-tech text-xs uppercase tracking-wider text-muted-app">
              Order Summary
            </h2>
            {orderItems.map((item) => {
              const itemTokens = (downloads || []).filter((d) => d.order_item_id === item.id);
              return (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-secondary-app border border-subtle-app flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5">
                    {item.artwork_url_snapshot && (
                      <img
                        src={item.artwork_url_snapshot}
                        alt={item.product_title_snapshot}
                        className="w-14 h-14 rounded-xl object-cover border border-subtle-app shrink-0"
                      />
                    )}
                    <div>
                      <div className="font-bold text-sm">{item.product_title_snapshot}</div>
                      <div className="text-xs text-violet-400">{item.license_name_snapshot}</div>
                      <div className="font-mono-tech text-xs text-muted-app mt-0.5">
                        Qty: {item.quantity} &times; {formatRwf(item.unit_price_rwf)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2">
                    <div className="font-mono-tech text-sm font-bold">
                      {formatRwf(item.line_total_rwf)}
                    </div>
                    {isPaid && itemTokens.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {itemTokens.map((dl) => (
                          <a
                            key={dl.id}
                            href={`/api/download?token=${encodeURIComponent(dl.token)}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              Download ({dl.download_count}/{dl.max_downloads})
                            </span>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-tech text-muted-app">
                        <Lock className="w-3 h-3" /> Locked until verified payment
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-subtle-app flex items-center justify-between">
            <span className="font-mono-tech text-xs uppercase text-muted-app">Order Total</span>
            <span className="font-mono-tech text-2xl font-bold text-primary-app">
              {formatRwf(order.total_rwf, order.currency)}
            </span>
          </div>
        </div>

        <div className="flex justify-between items-center">
          <Link
            to="/beats"
            className="inline-flex items-center gap-2 text-xs font-mono-tech uppercase text-secondary-app hover:text-primary-app"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Continue Exploring A$AP Sky</span>
          </Link>
        </div>
      </div>
    );
  }

  // RENDER GUEST CHECKOUT SCREEN
  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold">Your Cart Is Empty</h1>
        <p className="text-sm text-secondary-app">
          Select a beat license or add a sound kit before proceeding to guest checkout.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            to="/beats"
            className="px-5 py-2.5 rounded-full bg-violet-600 text-white text-xs font-semibold uppercase"
          >
            Explore Beats
          </Link>
          <Link
            to="/kits"
            className="px-5 py-2.5 rounded-full border border-subtle-app text-xs font-semibold uppercase"
          >
            Browse Sound Kits
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="mb-10">
        <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-2">
          NO ACCOUNT REQUIRED // SECURE DIGITAL DELIVERY
        </div>
        <h1 className="font-display font-extrabold text-3xl sm:text-5xl uppercase">
          GUEST CHECKOUT
        </h1>
      </div>

      {validationError && (
        <div className="mb-8 p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-sm flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      <form
        onSubmit={handleCheckoutSubmit}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
      >
        {/* Left: Customer Delivery Info & Rwanda Payment Methods */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-6 sm:p-7 rounded-3xl bg-surface-app border border-subtle-app space-y-5">
            <h2 className="font-display text-xl font-bold">1. Delivery & Licensing Information</h2>
            <p className="text-xs text-muted-app">
              Download authorizations and license documentation are sent directly to your email address upon verified payment.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1.5">
                  Full Legal / Artist Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={customer.full_name}
                  onChange={(e) => setCustomer({ ...customer, full_name: e.target.value })}
                  placeholder="Used on your beat license agreement"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                />
                {fieldErrors.full_name && (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.full_name}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Email Address (Mandatory) <span className="text-rose-400">*</span>
                </label>
                <input
                  type="email"
                  value={customer.email}
                  onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Country <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={customer.country}
                  onChange={(e) => setCustomer({ ...customer, country: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                />
                {fieldErrors.country && (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.country}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1.5">
                  Phone / Mobile Money Number{' '}
                  {(paymentMethod === 'MTN Mobile Money' || paymentMethod === 'Airtel Money') && (
                    <span className="text-rose-400">*</span>
                  )}
                </label>
                <input
                  type="tel"
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                  placeholder="+250 78X XXX XXX"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs text-rose-400">{fieldErrors.phone}</p>
                )}
              </div>
            </div>
          </div>

          {/* Rwanda Payment Method Selection */}
          <div className="p-6 sm:p-7 rounded-3xl bg-surface-app border border-subtle-app space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">2. Payment Method (RWF)</h2>
              <span className="font-mono-tech text-[11px] text-violet-400">RWANDA & GLOBAL</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const active = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`p-4 rounded-2xl border text-left transition ${
                      active
                        ? 'border-violet-500 bg-violet-500/12'
                        : 'border-subtle-app bg-secondary-app hover:border-violet-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="w-5 h-5 text-violet-400" />
                      <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded bg-elevated-app text-muted-app">
                        {pm.badge}
                      </span>
                    </div>
                    <div className="font-bold text-sm mt-2.5">{pm.label}</div>
                    <div className="text-xs text-muted-app mt-1">{pm.description}</div>
                  </button>
                );
              })}
            </div>

            {validatedSummary?.integrations && !validatedSummary.integrations.payment_gateway_configured && (
              <div className="p-3.5 rounded-xl bg-secondary-app border border-subtle-app text-xs text-secondary-app flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Gateway Status:</strong> Live Flutterwave / DPO Pay Rwanda merchant keys are not configured in this deployment. Submitting records a verified server-priced <code>Pending</code> order without storing card data or simulating payment success.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Server-Verified Order Summary */}
        <div className="lg:col-span-5">
          <div className="p-6 sm:p-7 rounded-3xl bg-surface-app border border-strong-app space-y-5 sticky top-24">
            <h2 className="font-display text-xl font-bold">Verified Order Summary</h2>

            {validating ? (
              <div className="py-8 text-center text-xs font-mono-tech text-muted-app">
                VERIFYING LIVE CATALOG PRICES...
              </div>
            ) : (
              <>
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {(validatedSummary?.items || items).map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 py-2.5 border-b border-subtle-app"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{item.title}</div>
                        <div className="text-xs text-violet-400">
                          {item.license_name} &times; {item.quantity}
                        </div>
                      </div>
                      <div className="font-mono-tech text-sm font-semibold shrink-0">
                        {formatRwf(
                          item.line_total_rwf ?? Number(item.unit_price_rwf) * Number(item.quantity)
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 text-sm pt-2">
                  <div className="flex justify-between text-secondary-app">
                    <span>Subtotal</span>
                    <span className="font-mono-tech">
                      {formatRwf(validatedSummary?.subtotal_rwf || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-secondary-app">
                    <span>Processing Fees</span>
                    <span className="font-mono-tech">
                      {formatRwf(validatedSummary?.fee_rwf || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-lg font-bold pt-3 border-t border-subtle-app">
                    <span>Final Total</span>
                    <span className="font-mono-tech text-violet-400">
                      {formatRwf(validatedSummary?.total_rwf || 0)}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || Boolean(validationError)}
                  className="w-full py-4 px-6 rounded-2xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white font-semibold text-sm uppercase tracking-wider shadow-xl shadow-violet-600/25 transition"
                >
                  {submitting ? 'Initializing Secure Order...' : 'Confirm & Proceed to Payment'}
                </button>
              </>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
