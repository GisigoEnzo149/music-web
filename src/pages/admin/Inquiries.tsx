import { useState, type FormEvent } from 'react'
import { Eye, MessageSquare } from 'lucide-react'
import {
  Alert,
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Select,
  Spinner,
  Textarea,
} from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { formatDateTime, formatMoney } from '../../lib/format'
import { useResource } from '../../lib/useResource'
import type { Inquiry, InquiryStatus } from '../../types'

const STATUSES: InquiryStatus[] = ['new', 'in_review', 'quoted', 'booked', 'closed']

export default function AdminInquiries() {
  const [status, setStatus] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Inquiry | null>(null)
  const [notes, setNotes] = useState('')
  const [modalStatus, setModalStatus] = useState<InquiryStatus>('new')
  const [saving, setSaving] = useState(false)
  const { data: inquiries = [], error, loading, reload } = useResource<Inquiry[]>(
    `/api/admin/inquiries${status ? `?status=${status}` : ''}`,
  )

  const open = (inquiry: Inquiry) => {
    setSelected(inquiry)
    setNotes(inquiry.adminNotes ?? '')
    setModalStatus(inquiry.status)
  }

  const update = async (id: string, nextStatus: InquiryStatus, adminNotes: string | null) => {
    setSaving(true)
    setActionError(null)
    try {
      await api(`/api/admin/inquiries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, adminNotes }),
      })
      reload()
      return true
    } catch (cause) {
      setActionError(errorMessage(cause))
      return false
    } finally {
      setSaving(false)
    }
  }

  const saveModal = async (event: FormEvent) => {
    event.preventDefault()
    if (!selected) return
    if (await update(selected.id, modalStatus, notes.trim() || null)) setSelected(null)
  }

  return (
    <>
      <PageHeader
        title="Inquiries"
        description="Quote and booking requests from the services page."
        action={
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by status"
            className="w-44"
          >
            <option value="">All statuses</option>
            {STATUSES.map((option) => (
              <option key={option} value={option}>
                {option.replace('_', ' ')}
              </option>
            ))}
          </Select>
        }
      />

      {(error || actionError) && <Alert>{error ?? actionError}</Alert>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading inquiries" />
        </div>
      ) : inquiries.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-10 w-10" />}
          title="No inquiries"
          description={status ? 'No inquiries with that status.' : 'Requests sent from the services page appear here.'}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="border-b border-border text-left font-mono text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Received</th>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Budget</th>
                <th className="px-4 py-3">Message</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {inquiries.map((inquiry) => (
                <tr key={inquiry.id}>
                  <td className="px-4 py-3 text-xs text-muted">{formatDateTime(inquiry.createdAt)}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{inquiry.name}</p>
                    <p className="text-xs text-muted">{inquiry.email}</p>
                    {inquiry.phone && <p className="text-xs text-muted">{inquiry.phone}</p>}
                  </td>
                  <td className="px-4 py-3 text-sm">{inquiry.serviceName ?? 'General'}</td>
                  <td className="px-4 py-3 font-mono">
                    {inquiry.budget === null ? '—' : formatMoney(inquiry.budget)}
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    <p className="line-clamp-2 text-sm text-muted">{inquiry.message}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Select
                      value={inquiry.status}
                      disabled={saving}
                      onChange={(event) => void update(inquiry.id, event.target.value as InquiryStatus, inquiry.adminNotes)}
                      aria-label={`Status for the inquiry from ${inquiry.name}`}
                      className="w-36 py-1.5 text-xs"
                    >
                      {STATUSES.map((option) => (
                        <option key={option} value={option}>
                          {option.replace('_', ' ')}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => open(inquiry)}
                      aria-label={`Open the inquiry from ${inquiry.name}`}
                      className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={selected !== null}
        title={selected ? `Inquiry from ${selected.name}` : 'Inquiry'}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <form onSubmit={(event) => void saveModal(event)} className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Email</dt>
                <dd className="mt-0.5">{selected.email}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Phone</dt>
                <dd className="mt-0.5">{selected.phone ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Service</dt>
                <dd className="mt-0.5">{selected.serviceName ?? 'General'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Budget</dt>
                <dd className="mt-0.5 font-mono">{selected.budget === null ? '—' : formatMoney(selected.budget)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Preferred date</dt>
                <dd className="mt-0.5">{selected.preferredDate ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Received</dt>
                <dd className="mt-0.5">{formatDateTime(selected.createdAt)}</dd>
              </div>
            </dl>

            <div>
              <p className="text-xs uppercase tracking-wider text-muted">Message</p>
              <p className="mt-1 whitespace-pre-wrap rounded-xl border border-border bg-surface-2 p-4 text-sm">
                {selected.message}
              </p>
            </div>

            <Field label="Status" htmlFor="inquiry-status">
              <Select
                id="inquiry-status"
                value={modalStatus}
                onChange={(event) => setModalStatus(event.target.value as InquiryStatus)}
              >
                {STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {option.replace('_', ' ')}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Your notes" htmlFor="inquiry-notes" hint="Only visible here.">
              <Textarea
                id="inquiry-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Quote sent, waiting for confirmation…"
              />
            </Field>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setSelected(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  )
}
