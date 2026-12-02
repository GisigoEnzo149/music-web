import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Calendar as CalendarIcon,
  List,
  Check,
  X,
  Mail,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { useToast } from '../../contexts/ToastContext';

export default function AdminBookingsPage() {
  const { adminFetch } = useAdminAuth();
  const { notify } = useToast();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');

  // Calendar month cursor
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (serviceFilter !== 'all') params.set('service', serviceFilter);
      if (dateFilter) params.set('date', dateFilter);
      if (search.trim()) params.set('search', search.trim());

      const data = await adminFetch(`/api/bookings?${params.toString()}`);
      setBookings(data || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, statusFilter, serviceFilter, dateFilter, search, notify]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const updateBooking = async (id, payload) => {
    try {
      const updated = await adminFetch('/api/bookings', {
        method: 'PUT',
        body: JSON.stringify({ id, ...payload }),
      });
      notify(`Booking ${updated.booking_ref} updated (${updated.status}).`, 'success');
      if (selectedBooking?.id === id) {
        setSelectedBooking(updated);
      }
      await loadBookings();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  // Calendar grid cells
  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayBookings = bookings.filter((b) => b.preferred_date === iso);
      cells.push({ day, iso, bookings: dayBookings });
    }
    return cells;
  }, [calMonth, bookings]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Studio Bookings Management</h2>
          <p className="text-xs text-secondary-app mt-0.5">
            Approve, reject, complete, or annotate sessions. Double-booking is automatically blocked upon approval.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
              viewMode === 'list'
                ? 'bg-violet-600 text-white border-violet-500'
                : 'bg-surface-app border-subtle-app text-secondary-app'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List View</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
              viewMode === 'calendar'
                ? 'bg-violet-600 text-white border-violet-500'
                : 'bg-surface-app border-subtle-app text-secondary-app'
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Calendar View</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-app absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client or ref..."
            className="w-full pl-10 pr-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
          />
        </div>
        <select
          value={serviceFilter}
          onChange={(e) => setServiceFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
        >
          <option value="all">All Services</option>
          <option value="Recording">Recording</option>
          <option value="Mixing">Mixing</option>
          <option value="Mastering">Mastering</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-mono-tech"
        />
      </div>

      {viewMode === 'calendar' ? (
        <div className="p-5 rounded-2xl bg-surface-app border border-subtle-app space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">
              {calMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                className="p-2 rounded-lg border border-subtle-app"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                className="p-2 rounded-lg border border-subtle-app"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center font-mono-tech text-[10px] uppercase text-muted-app">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((cell, idx) =>
              cell === null ? (
                <div key={`empty-${idx}`} className="h-24 rounded-xl bg-secondary-app/30" />
              ) : (
                <div
                  key={cell.iso}
                  className="h-24 p-2 rounded-xl bg-secondary-app border border-subtle-app overflow-y-auto space-y-1"
                >
                  <div className="font-mono-tech text-[11px] text-muted-app">{cell.day}</div>
                  {cell.bookings.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setSelectedBooking(b);
                        setNotesDraft(b.internal_notes || '');
                      }}
                      className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] truncate ${
                        b.status === 'Approved'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : b.status === 'Pending'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-zinc-700/40 text-zinc-300'
                      }`}
                    >
                      {b.preferred_time} {b.service_name}
                    </button>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-surface-app border border-subtle-app overflow-hidden">
          {loading ? (
            <div className="p-12 text-center font-mono-tech text-xs text-muted-app">LOADING BOOKINGS...</div>
          ) : bookings.length === 0 ? (
            <div className="p-12 text-center text-sm text-secondary-app">
              No studio bookings match the current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-subtle-app bg-secondary-app font-mono-tech text-[10px] uppercase text-muted-app">
                    <th className="py-3.5 px-4">Reference</th>
                    <th className="py-3.5 px-4">Client / Artist</th>
                    <th className="py-3.5 px-4">Service</th>
                    <th className="py-3.5 px-4">Requested Slot</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-elevated-app/50">
                      <td className="py-3.5 px-4 font-mono-tech font-bold">{b.booking_ref}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold">
                          {b.customer_name} {b.artist_name ? `(${b.artist_name})` : ''}
                        </div>
                        <div className="text-muted-app">{b.customer_email} • {b.customer_phone}</div>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-violet-400">{b.service_name}</td>
                      <td className="py-3.5 px-4 font-mono-tech">
                        {b.preferred_date} @ {b.preferred_time}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-mono-tech text-[10px] uppercase ${
                            b.status === 'Approved'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : b.status === 'Pending'
                                ? 'bg-amber-500/15 text-amber-300'
                                : b.status === 'Completed'
                                  ? 'bg-violet-500/20 text-violet-300'
                                  : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {b.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => updateBooking(b.id, { status: 'Approved' })}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 font-semibold inline-flex items-center gap-1"
                              >
                                <Check className="w-3 h-3" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => updateBooking(b.id, { status: 'Rejected' })}
                                className="px-2.5 py-1 rounded-lg bg-rose-600/20 text-rose-300 font-semibold"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBooking(b);
                              setNotesDraft(b.internal_notes || '');
                            }}
                            className="px-2.5 py-1 rounded-lg border border-subtle-app hover:border-violet-500/40"
                          >
                            Details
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
      )}

      {/* Booking Detail + Private Internal Notes Drawer */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-app border border-strong-app rounded-3xl max-w-xl w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-subtle-app pb-4">
              <div>
                <div className="font-mono-tech text-xs text-violet-400">{selectedBooking.booking_ref}</div>
                <h3 className="font-display text-xl font-bold">
                  {selectedBooking.service_name} — {selectedBooking.customer_name}
                </h3>
              </div>
              <button type="button" onClick={() => setSelectedBooking(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-secondary-app p-4 rounded-2xl border border-subtle-app">
              <div>
                <span className="text-muted-app block">Preferred Date & Time</span>
                <strong className="font-mono-tech">
                  {selectedBooking.preferred_date} @ {selectedBooking.preferred_time}
                </strong>
              </div>
              <div>
                <span className="text-muted-app block">Status</span>
                <strong>{selectedBooking.status}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-muted-app block">Project Description</span>
                <p className="mt-1 text-primary-app leading-relaxed">
                  {selectedBooking.project_description}
                </p>
              </div>
              {selectedBooking.additional_notes && (
                <div className="col-span-2">
                  <span className="text-muted-app block">Client Notes</span>
                  <p className="mt-1 text-secondary-app">{selectedBooking.additional_notes}</p>
                </div>
              )}
            </div>

            {/* Private Admin-Only Internal Notes */}
            <div>
              <label className="block text-xs font-semibold mb-1">
                Private Internal Studio Notes (Never exposed to customers)
              </label>
              <textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Room prep, mic locker setup, deposit tracking..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary-app border border-subtle-app text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-subtle-app">
              <a
                href={`mailto:${selectedBooking.customer_email}?subject=${encodeURIComponent(
                  `A$AP Sky Studio Session (${selectedBooking.booking_ref})`
                )}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-subtle-app text-xs font-semibold"
              >
                <Mail className="w-3.5 h-3.5 text-violet-400" />
                <span>Email Client</span>
              </a>

              <div className="flex flex-wrap gap-2">
                <select
                  value={selectedBooking.status}
                  onChange={(e) =>
                    updateBooking(selectedBooking.id, {
                      status: e.target.value,
                      internal_notes: notesDraft,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-secondary-app border border-subtle-app text-xs font-semibold"
                >
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Completed">Completed</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    updateBooking(selectedBooking.id, { internal_notes: notesDraft })
                  }
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                >
                  Save Notes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
