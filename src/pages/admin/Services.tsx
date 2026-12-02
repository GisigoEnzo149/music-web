import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Spinner,
  Textarea,
} from '../../components/ui'
import { ApiError, api, errorMessage } from '../../lib/api'
import { formatMoney } from '../../lib/format'
import { useResource } from '../../lib/useResource'
import type { AdminService } from '../../types'

interface ServiceForm {
  name: string
  slug: string
  description: string
  priceFrom: string
  priceUnit: string
  turnaroundDays: string
  features: string
  sortOrder: string
  isPublished: boolean
}

const EMPTY_FORM: ServiceForm = {
  name: '',
  slug: '',
  description: '',
  priceFrom: '',
  priceUnit: 'per project',
  turnaroundDays: '',
  features: '',
  sortOrder: '0',
  isPublished: true,
}

export default function AdminServices() {
  const { data: services = [], error, loading, reload } = useResource<AdminService[]>('/api/admin/services')
  const [actionError, setActionError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminService | null>(null)
  const [form, setForm] = useState<ServiceForm>(EMPTY_FORM)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setFieldErrors({})
    setFormError(null)
    setModalOpen(true)
  }

  const openEdit = (service: AdminService) => {
    setEditing(service)
    setForm({
      name: service.name,
      slug: service.slug,
      description: service.description,
      priceFrom: service.priceFrom === null ? '' : String(service.priceFrom),
      priceUnit: service.priceUnit,
      turnaroundDays: service.turnaroundDays === null ? '' : String(service.turnaroundDays),
      features: service.features.join('\n'),
      sortOrder: String(service.sortOrder),
      isPublished: service.isPublished,
    })
    setFieldErrors({})
    setFormError(null)
    setModalOpen(true)
  }

  const update = <K extends keyof ServiceForm>(key: K, value: ServiceForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setFormError(null)
    setFieldErrors({})

    const values = {
      name: form.name,
      slug: form.slug || undefined,
      description: form.description,
      priceFrom: form.priceFrom === '' ? null : Number(form.priceFrom),
      priceUnit: form.priceUnit,
      turnaroundDays: form.turnaroundDays === '' ? null : Number(form.turnaroundDays),
      features: form.features
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      sortOrder: form.sortOrder === '' ? 0 : Number(form.sortOrder),
      isPublished: form.isPublished,
    }

    try {
      const path = editing ? `/api/admin/services/${editing.id}` : '/api/admin/services'
      await api(path, { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(values) })
      setModalOpen(false)
      setActionError(null)
      reload()
    } catch (cause) {
      if (cause instanceof ApiError) {
        setFieldErrors(cause.fieldErrors)
        setFormError(cause.message)
      } else {
        setFormError(errorMessage(cause))
      }
    } finally {
      setSaving(false)
    }
  }

  const remove = async (service: AdminService) => {
    if (!window.confirm(`Delete "${service.name}"? Inquiries that referred to it are kept.`)) return
    try {
      await api(`/api/admin/services/${service.id}`, { method: 'DELETE' })
      setActionError(null)
      reload()
    } catch (cause) {
      setActionError(errorMessage(cause))
    }
  }

  return (
    <>
      <PageHeader
        title="Services"
        description="The studio services shown on the site and offered in the quote form."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New service
          </Button>
        }
      />

      {(error || actionError) && <Alert>{error ?? actionError}</Alert>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading services" />
        </div>
      ) : services.length === 0 ? (
        <EmptyState
          title="No services yet"
          description="Add the studio services you offer."
          action={<Button onClick={openCreate}>New service</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left font-mono text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Turnaround</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {services.map((service) => (
                <tr key={service.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">{service.name}</p>
                    <p className="font-mono text-xs text-muted">
                      /{service.slug} · order {service.sortOrder}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {service.priceFrom === null ? '—' : `${formatMoney(service.priceFrom)} ${service.priceUnit}`}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs uppercase tracking-wider text-muted">
                    {service.turnaroundDays === null
                      ? '—'
                      : `${service.turnaroundDays} ${service.turnaroundDays === 1 ? 'day' : 'days'}`}
                  </td>
                  <td className="px-4 py-3">
                    {service.isPublished ? (
                      <Badge className="border-success/40 text-success">Published</Badge>
                    ) : (
                      <Badge>Draft</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(service)}
                        aria-label={`Edit ${service.name}`}
                        className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(service)}
                        aria-label={`Delete ${service.name}`}
                        className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit service' : 'New service'} onClose={() => setModalOpen(false)}>
        <form onSubmit={(event) => void save(event)} className="space-y-4" noValidate>
          {formError && <Alert>{formError}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="service-name" error={fieldErrors.name}>
              <Input id="service-name" value={form.name} onChange={(event) => update('name', event.target.value)} required />
            </Field>
            <Field label="URL slug" htmlFor="service-slug" error={fieldErrors.slug} hint="Leave empty to use the name.">
              <Input id="service-slug" value={form.slug} onChange={(event) => update('slug', event.target.value)} />
            </Field>
          </div>

          <Field label="Description" htmlFor="service-description" error={fieldErrors.description}>
            <Textarea id="service-description" value={form.description} onChange={(event) => update('description', event.target.value)} className="min-h-20" />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Price from (USD)" htmlFor="service-price" error={fieldErrors.priceFrom}>
              <Input id="service-price" type="number" min={0} step="0.01" value={form.priceFrom} onChange={(event) => update('priceFrom', event.target.value)} />
            </Field>
            <Field label="Price unit" htmlFor="service-unit" error={fieldErrors.priceUnit}>
              <Input id="service-unit" value={form.priceUnit} onChange={(event) => update('priceUnit', event.target.value)} placeholder="per track" />
            </Field>
            <Field label="Turnaround (days)" htmlFor="service-days" error={fieldErrors.turnaroundDays}>
              <Input id="service-days" type="number" min={0} value={form.turnaroundDays} onChange={(event) => update('turnaroundDays', event.target.value)} />
            </Field>
          </div>

          <Field label="Features" htmlFor="service-features" error={fieldErrors.features} hint="One per line.">
            <Textarea id="service-features" value={form.features} onChange={(event) => update('features', event.target.value)} placeholder={'Full stereo mix\nTwo revisions included'} />
          </Field>

          <div className="flex flex-wrap items-end justify-between gap-6">
            <Field label="Display order" htmlFor="service-order" error={fieldErrors.sortOrder} hint="Lower numbers come first.">
              <Input id="service-order" type="number" min={0} value={form.sortOrder} onChange={(event) => update('sortOrder', event.target.value)} className="w-28" />
            </Field>
            <Checkbox id="service-published" label="Published on the site" checked={form.isPublished} onChange={(event) => update('isPublished', event.target.checked)} />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save changes' : 'Create service'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}
