import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { CoverArt } from '../../components/CoverArt'
import { FileInput } from '../../components/FileInput'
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
import { ApiError, api, errorMessage, toFormData } from '../../lib/api'
import { formatBytes, formatMoney } from '../../lib/format'
import { useResource } from '../../lib/useResource'
import type { AdminKit } from '../../types'

interface KitForm {
  title: string
  slug: string
  category: string
  price: string
  sampleCount: string
  description: string
  isFeatured: boolean
  isPublished: boolean
}

const EMPTY_FORM: KitForm = {
  title: '',
  slug: '',
  category: '',
  price: '',
  sampleCount: '',
  description: '',
  isFeatured: false,
  isPublished: true,
}

const NO_FILES: Record<'cover' | 'download', File | null> = { cover: null, download: null }

export default function AdminKits() {
  const { data: kits = [], error, loading, reload } = useResource<AdminKit[]>('/api/admin/kits')
  const [actionError, setActionError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminKit | null>(null)
  const [form, setForm] = useState<KitForm>(EMPTY_FORM)
  const [files, setFiles] = useState(NO_FILES)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setFiles(NO_FILES)
    setFieldErrors({})
    setFormError(null)
    setModalOpen(true)
  }

  const openEdit = (kit: AdminKit) => {
    setEditing(kit)
    setForm({
      title: kit.title,
      slug: kit.slug,
      category: kit.category,
      price: String(kit.price),
      sampleCount: kit.sampleCount === null ? '' : String(kit.sampleCount),
      description: kit.description,
      isFeatured: kit.isFeatured,
      isPublished: kit.isPublished,
    })
    setFiles(NO_FILES)
    setFieldErrors({})
    setFormError(null)
    setModalOpen(true)
  }

  const update = <K extends keyof KitForm>(key: K, value: KitForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setFormError(null)
    setFieldErrors({})

    const values = {
      title: form.title,
      slug: form.slug || undefined,
      category: form.category,
      price: form.price,
      sampleCount: form.sampleCount || null,
      description: form.description,
      isFeatured: form.isFeatured,
      isPublished: form.isPublished,
    }

    try {
      const path = editing ? `/api/admin/kits/${editing.id}` : '/api/admin/kits'
      await api(path, { method: editing ? 'PATCH' : 'POST', body: toFormData(values, files) })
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

  const remove = async (kit: AdminKit) => {
    if (!window.confirm(`Delete "${kit.title}"? Past orders keep their record of it.`)) return
    try {
      await api(`/api/admin/kits/${kit.id}`, { method: 'DELETE' })
      setActionError(null)
      reload()
    } catch (cause) {
      setActionError(errorMessage(cause))
    }
  }

  return (
    <>
      <PageHeader
        title="Sound kits"
        description="Upload the kit archive and a cover image, then set the price."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New kit
          </Button>
        }
      />

      {(error || actionError) && <Alert>{error ?? actionError}</Alert>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading sound kits" />
        </div>
      ) : kits.length === 0 ? (
        <EmptyState
          title="No sound kits yet"
          description="Upload your first kit with a ZIP archive."
          action={<Button onClick={openCreate}>New kit</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border text-left font-mono text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Kit</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {kits.map((kit) => (
                <tr key={kit.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                        <CoverArt src={kit.coverUrl} title={kit.title} id={kit.id} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{kit.title}</p>
                        <p className="truncate font-mono text-xs text-muted">/{kit.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs uppercase tracking-wider text-muted">
                    {[kit.category, kit.sampleCount !== null ? `${kit.sampleCount} samples` : null, formatBytes(kit.fileSizeBytes)]
                      .filter(Boolean)
                      .join(' · ')}
                  </td>
                  <td className="px-4 py-3 font-mono">{formatMoney(kit.price)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {kit.isPublished ? (
                        <Badge className="border-success/40 text-success">Published</Badge>
                      ) : (
                        <Badge>Draft</Badge>
                      )}
                      {kit.isFeatured && <Badge className="border-highlight/40 text-highlight">Featured</Badge>}
                      {!kit.hasDownload && <Badge className="border-danger/40 text-danger">No file</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(kit)}
                        aria-label={`Edit ${kit.title}`}
                        className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(kit)}
                        aria-label={`Delete ${kit.title}`}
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

      <Modal open={modalOpen} title={editing ? 'Edit sound kit' : 'New sound kit'} onClose={() => setModalOpen(false)}>
        <form onSubmit={(event) => void save(event)} className="space-y-4" noValidate>
          {formError && <Alert>{formError}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" htmlFor="kit-title" error={fieldErrors.title}>
              <Input id="kit-title" value={form.title} onChange={(event) => update('title', event.target.value)} required />
            </Field>
            <Field label="URL slug" htmlFor="kit-slug" error={fieldErrors.slug} hint="Leave empty to use the title.">
              <Input id="kit-slug" value={form.slug} onChange={(event) => update('slug', event.target.value)} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Category" htmlFor="kit-category" error={fieldErrors.category}>
              <Input id="kit-category" value={form.category} onChange={(event) => update('category', event.target.value)} placeholder="Drum Kit" required />
            </Field>
            <Field label="Price (USD)" htmlFor="kit-price" error={fieldErrors.price}>
              <Input id="kit-price" type="number" min={0} step="0.01" value={form.price} onChange={(event) => update('price', event.target.value)} required />
            </Field>
            <Field label="Number of samples" htmlFor="kit-samples" error={fieldErrors.sampleCount}>
              <Input id="kit-samples" type="number" min={0} value={form.sampleCount} onChange={(event) => update('sampleCount', event.target.value)} />
            </Field>
          </div>

          <Field label="Description" htmlFor="kit-description" error={fieldErrors.description}>
            <Textarea id="kit-description" value={form.description} onChange={(event) => update('description', event.target.value)} className="min-h-20" />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <FileInput
              id="kit-cover"
              label="Cover image"
              accept="image/jpeg,image/png,image/webp,image/avif"
              file={files.cover}
              onChange={(file) => setFiles((current) => ({ ...current, cover: file }))}
              hint="Optional. JPG, PNG or WebP."
              error={fieldErrors.cover}
            />
            <FileInput
              id="kit-download"
              label={editing ? 'Replace download file' : 'Download file'}
              accept=".zip,.rar,.7z"
              file={files.download}
              onChange={(file) => setFiles((current) => ({ ...current, download: file }))}
              hint="Private. Released to paid orders only."
              error={fieldErrors.download}
            />
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <Checkbox id="kit-published" label="Published in the store" checked={form.isPublished} onChange={(event) => update('isPublished', event.target.checked)} />
            <Checkbox id="kit-featured" label="Featured" checked={form.isFeatured} onChange={(event) => update('isFeatured', event.target.checked)} />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save changes' : 'Create kit'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}
