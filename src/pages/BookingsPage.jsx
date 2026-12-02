import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mic2, Sliders, Sparkles, CheckCircle2, Calendar, Clock, AlertCircle } from 'lucide-react';
import { useStoreData } from '../contexts/StoreDataContext';
import { useToast } from '../contexts/ToastContext';
import { formatRwf, updatePageMeta } from '../lib/formatters';

export default function BookingsPage() {
  const { services, settings } = useStoreData();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();

  const preselectedService = searchParams.get('service') || '';

  const [form, setForm] = useState({
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    artist_name: '',
    service_name: preselectedService || 'Recording',
    preferred_date: '',
    preferred_time: '14:00',
    project_description: '',
    additional_notes: '',
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    updatePageMeta({
      title: 'Studio Bookings & Audio Engineering',
      description:
        'Book Recording, Mixing, and Mastering sessions with A$AP Sky.',
    });
  }, []);

  useEffect(() => {
    if (preselectedService) {
      setForm((prev) => ({ ...prev, service_name: preselectedService }));
    } else if (services.length > 0 && !form.service_name) {
      setForm((prev) => ({ ...prev, service_name: services[0].name }));
    }
  }, [preselectedService, services]);

  const validate = () => {
    const next = {};
    if (!form.customer_name.trim()) next.customer_name = 'Full name is required.';
    if (!form.customer_email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customer_email)) {
      next.customer_email = 'A valid email address is required.';
    }
    if (!form.customer_phone.trim()) next.customer_phone = 'Contact phone number is required.';
    if (!form.service_name) next.service_name = 'Please choose a studio service.';
    if (!form.preferred_date) next.preferred_date = 'Please choose a preferred date.';
    if (!form.preferred_time) next.preferred_time = 'Please choose a preferred time.';
    if (!form.project_description.trim() || form.project_description.trim().length < 10) {
      next.project_description = 'Please describe your project (at least 10 characters).';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const matchedSvc = services.find((s) => s.name === form.service_name);
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          service_id: matchedSvc?.id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Booking submission failed.');
      setConfirmation(data.booking);
      notify('Booking request submitted! Reference generated.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const minDate = new Date().toISOString().slice(0, 10);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-3xl pb-12 border-b border-subtle-app">
        <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-2">
          A$AP SKY // AUDIO ENGINEERING SERVICES
        </div>
        <h1 className="font-display font-extrabold text-4xl sm:text-6xl uppercase tracking-tight">
          WORK WITH ME.
        </h1>
        <p className="mt-3 text-secondary-app text-sm sm:text-base leading-relaxed">
          Select Recording, Mixing, or Mastering below to request a dedicated session. Every booking request is reviewed against studio availability before confirmation.
        </p>
      </div>

      {/* Service Selection Cards */}
      <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
        {services.map((svc, idx) => {
          const Icon = idx === 0 ? Mic2 : idx === 1 ? Sliders : Sparkles;
          const selected = form.service_name === svc.name;
          return (
            <button
              key={svc.id}
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, service_name: svc.name }))}
              className={`text-left p-6 rounded-3xl border transition-all ${
                selected
                  ? 'border-violet-500 bg-violet-500/12 shadow-xl shadow-violet-600/15'
                  : 'border-subtle-app bg-surface-app hover:border-violet-500/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-2xl bg-violet-600/20 border border-violet-500/35 flex items-center justify-center">
                  <Icon className="w-5 h-5 text-violet-400" />
                </div>
                <span className="font-mono-tech text-xs font-bold text-violet-400">
                  FROM {formatRwf(svc.starting_price_rwf)}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold mt-4">{svc.name}</h2>
              <p className="mt-2 text-xs text-secondary-app leading-relaxed">{svc.description}</p>
              {Array.isArray(svc.deliverables) && svc.deliverables.length > 0 && (
                <div className="mt-4 pt-3 border-t border-subtle-app flex flex-wrap gap-1.5">
                  {svc.deliverables.map((d, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-secondary-app font-mono-tech text-[10px] text-muted-app"
                    >
                      {d}
                    </span>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Booking Request Form or Confirmation */}
      <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8">
          {confirmation ? (
            <div className="p-8 sm:p-10 rounded-3xl bg-surface-app border border-emerald-500/40 space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="font-mono-tech text-xs uppercase tracking-widest text-emerald-400">
                REQUEST SAVED — STATUS: {confirmation.status.toUpperCase()}
              </div>
              <h2 className="font-display text-3xl font-bold">
                Reference: <span className="text-violet-400">{confirmation.booking_ref}</span>
              </h2>
              <p className="text-sm text-secondary-app leading-relaxed">
                Thank you, <strong className="text-primary-app">{confirmation.customer_name}</strong>. Your{' '}
                <strong className="text-primary-app">{confirmation.service_name}</strong> request for{' '}
                <strong className="text-primary-app">{confirmation.preferred_date}</strong> at{' '}
                <strong className="text-primary-app">{confirmation.preferred_time}</strong> has been logged. Please note: a booking request is not a confirmed appointment until approved by A$AP Sky administration.
              </p>
              <button
                type="button"
                onClick={() => {
                  setConfirmation(null);
                  setForm((prev) => ({ ...prev, project_description: '', additional_notes: '' }));
                }}
                className="px-5 py-2.5 rounded-xl border border-subtle-app text-xs font-semibold hover:border-violet-500/50"
              >
                Submit Another Request
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="p-6 sm:p-8 rounded-3xl bg-surface-app border border-subtle-app space-y-5"
            >
              <h2 className="font-display text-2xl font-bold">Request a Studio Session</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Full Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.customer_name}
                    onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                  />
                  {errors.customer_name && (
                    <p className="mt-1 text-xs text-rose-400">{errors.customer_name}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Artist / Project Name <span className="text-muted-app">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={form.artist_name}
                    onChange={(e) => setForm({ ...form, artist_name: e.target.value })}
                    placeholder="Stage or project name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Email Address <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="email"
                    value={form.customer_email}
                    onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                    placeholder="artist@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                  />
                  {errors.customer_email && (
                    <p className="mt-1 text-xs text-rose-400">{errors.customer_email}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Phone / WhatsApp Number <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="tel"
                    value={form.customer_phone}
                    onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                    placeholder="+250 788 ..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                  />
                  {errors.customer_phone && (
                    <p className="mt-1 text-xs text-rose-400">{errors.customer_phone}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Selected Service <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={form.service_name}
                    onChange={(e) => setForm({ ...form, service_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                  >
                    {(services.length > 0
                      ? services
                      : [
                          { name: 'Recording' },
                          { name: 'Mixing' },
                          { name: 'Mastering' },
                        ]
                    ).map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Preferred Date <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      min={minDate}
                      value={form.preferred_date}
                      onChange={(e) => setForm({ ...form, preferred_date: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
                    />
                  </div>
                  {errors.preferred_date && (
                    <p className="mt-1 text-xs text-rose-400">{errors.preferred_date}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Preferred Time <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={form.preferred_time}
                    onChange={(e) => setForm({ ...form, preferred_time: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm font-mono-tech"
                  >
                    {['10:00', '12:00', '14:00', '16:00', '18:00', '20:00'].map((slot) => (
                      <option key={slot} value={slot}>
                        {slot} CAT
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Project Description <span className="text-rose-400">*</span>
                </label>
                <textarea
                  rows={4}
                  value={form.project_description}
                  onChange={(e) => setForm({ ...form, project_description: e.target.value })}
                  placeholder="Share track count, genre, sonic references, stem count, or session goals..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                />
                {errors.project_description && (
                  <p className="mt-1 text-xs text-rose-400">{errors.project_description}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Additional Notes <span className="text-muted-app">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={form.additional_notes}
                  onChange={(e) => setForm({ ...form, additional_notes: e.target.value })}
                  placeholder="Deadlines, vocal chain requests, or remote session preferences..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-semibold text-sm uppercase tracking-wider shadow-xl shadow-violet-600/25 transition"
              >
                {submitting ? 'Submitting Request...' : 'Submit Booking Request'}
              </button>
            </form>
          )}
        </div>

        {/* Studio Guidelines Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="p-6 rounded-3xl bg-surface-app border border-subtle-app space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <AlertCircle className="w-4 h-4 text-violet-400" />
              <span>Session Workflow</span>
            </div>
            <p className="text-xs text-secondary-app leading-relaxed">
              {settings.booking_notice ||
                'Every submitted request generates a unique reference and enters Pending status. Appointments are finalized once A$AP Sky confirms room/schedule availability.'}
            </p>
            <div className="pt-3 border-t border-subtle-app space-y-2.5 text-xs text-secondary-app">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-violet-400 shrink-0" />
                <span>Double-booking protection enforced on confirmed slots</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-violet-400 shrink-0" />
                <span>Timezone: {settings.timezone || 'Africa/Kigali (CAT)'}</span>
              </div>
            </div>
          </div>

          <div className="p-6 rounded-3xl bg-secondary-app border border-subtle-app space-y-2 text-xs">
            <div className="font-mono-tech uppercase text-muted-app">Direct Studio Desk</div>
            <div className="font-semibold text-primary-app text-sm">
              {settings.contact_email || 'studio@asapsky.rw'}
            </div>
            {settings.contact_phone && (
              <div className="font-mono-tech text-secondary-app">{settings.contact_phone}</div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
