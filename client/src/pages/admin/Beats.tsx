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
import { formatMoney } from '../../lib/format'
import { useResource } from '../../lib/useResource'
import type { AdminBeat } from '../../types'

interface BeatForm {
  title: string
  slug: string
  genre: string
  bpm: string
  musicalKey: string
  price: string
  durationSeconds: string
  licenseLabel: string
  description: string
  isFeatured: boolean
  isPublished: boolean
}

const EMPTY_FORM: BeatForm = {
  title: '',
  slug: '',
  genre: '',
  bpm: '',
  musicalKey: '',
  price: '',
  durationSeconds: '',
  licenseLabel: 'Non-exclusive lease',
  description: '',
  isFeatured: false,
  isPublished: true,
}

const NO_FILES: Record<'preview' | 'cover' | 'download', File | null> = { preview: null, cover: null, download: null }

export default function AdminBeats() {
  const { data: beats = [], error, loading, reload } = useResource<AdminBeat[]>('/api/admin/beats')
  const [actionError, setActionError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminBeat | null>(null)
  const [form, setForm] = useState<BeatForm>(EMPTY_FORM)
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

  const openEdit = (beat: AdminBeat) => {
    setEditing(beat)
    setForm({
      title: beat.title,
      slug: beat.slug,
      genre: beat.genre,
      bpm: String(beat.bpm),
      musicalKey: beat.musicalKey,
      price: String(beat.price),
      durationSeconds: beat.durationSeconds === null ? '' : String(beat.durationSeconds),
      licenseLabel: beat.licenseLabel,
      description: beat.description,
      isFeatured: beat.isFeatured,
      isPublished: beat.isPublished,
    })
    setFiles(NO_FILES)
    setFieldErrors({})
    setFormError(null)
    setModalOpen(true)
  }

  const update = <K extends keyof BeatForm>(key: K, value: BeatForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setFormError(null)
    setFieldErrors({})

    // Numbers go as strings; the server converts them and reports empty fields.
    const values = {
      title: form.title,
      slug: form.slug || undefined,
      genre: form.genre,
      bpm: form.bpm,
      musicalKey: form.musicalKey,
      price: form.price,
      durationSeconds: form.durationSeconds || null,
      licenseLabel: form.licenseLabel,
      description: form.description,
      isFeatured: form.isFeatured,
      isPublished: form.isPublished,
    }

    try {
      const path = editing ? `/api/admin/beats/${editing.id}` : '/api/admin/beats'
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

  const remove = async (beat: AdminBeat) => {
    if (!window.confirm(`Delete "${beat.title}"? Past orders keep their record of it.`)) return
    try {
      await api(`/api/admin/beats/${beat.id}`, { method: 'DELETE' })
      setActionError(null)
      reload()
    } catch (cause) {
      setActionError(errorMessage(cause))
    }
  }

  return (
    <>
      <PageHeader
        title="Beats"
        description="Upload previews, set prices and control what appears in the store."
        action={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New beat
          </Button>
        }
      />

      {(error || actionError) && <Alert>{error ?? actionError}</Alert>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading beats" />
        </div>
      ) : beats.length === 0 ? (
        <EmptyState
          title="No beats yet"
          description="Upload your first beat with an audio preview."
          action={<Button onClick={openCreate}>New beat</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border text-left font-mono text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Beat</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {beats.map((beat) => (
                <tr key={beat.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                        <CoverArt src={beat.coverUrl} title={beat.title} id={beat.id} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{beat.title}</p>
                        <p className="truncate font-mono text-xs text-muted">/{beat.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs uppercase tracking-wider text-muted">
                    {beat.genre} · {beat.bpm} BPM · {beat.musicalKey}
                  </td>
                  <td className="px-4 py-3 font-mono">{formatMoney(beat.price)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {beat.isPublished ? (
                        <Badge className="border-success/40 text-success">Published</Badge>
                      ) : (
                        <Badge>Draft</Badge>
                      )}
                      {beat.isFeatured && <Badge className="border-highlight/40 text-highlight">Featured</Badge>}
                      {!beat.hasDownload && <Badge className="border-danger/40 text-danger">No file</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(beat)}
                        aria-label={`Edit ${beat.title}`}
                        className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(beat)}
                        aria-label={`Delete ${beat.title}`}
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

      <Modal open={modalOpen} title={editing ? 'Edit beat' : 'New beat'} onClose={() => setModalOpen(false)}>
        <form onSubmit={(event) => void save(event)} className="space-y-4" noValidate>
          {formError && <Alert>{formError}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" htmlFor="beat-title" error={fieldErrors.title}>
              <Input id="beat-title" value={form.title} onChange={(event) => update('title', event.target.value)} required />
            </Field>
            <Field label="URL slug" htmlFor="beat-slug" error={fieldErrors.slug} hint="Leave empty to use the title.">
              <Input id="beat-slug" value={form.slug} onChange={(event) => update('slug', event.target.value)} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Genre" htmlFor="beat-genre" error={fieldErrors.genre}>
              <Input id="beat-genre" value={form.genre} onChange={(event) => update('genre', event.target.value)} required />
            </Field>
            <Field label="BPM" htmlFor="beat-bpm" error={fieldErrors.bpm}>
              <Input id="beat-bpm" type="number" min={40} max={300} value={form.bpm} onChange={(event) => update('bpm', event.target.value)} required />
            </Field>
            <Field label="Key" htmlFor="beat-key" error={fieldErrors.musicalKey}>
              <Input id="beat-key" value={form.musicalKey} onChange={(event) => update('musicalKey', event.target.value)} placeholder="C minor" required />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Price (USD)" htmlFor="beat-price" error={fieldErrors.price}>
              <Input id="beat-price" type="number" min={0} step="0.01" value={form.price} onChange={(event) => update('price', event.target.value)} required />
            </Field>
            <Field label="Length in seconds" htmlFor="beat-duration" error={fieldErrors.durationSeconds}>
              <Input id="beat-duration" type="number" min={1} value={form.durationSeconds} onChange={(event) => update('durationSeconds', event.target.value)} />
            </Field>
            <Field label="Licence" htmlFor="beat-licence" error={fieldErrors.licenseLabel}>
              <Input id="beat-licence" value={form.licenseLabel} onChange={(event) => update('licenseLabel', event.target.value)} />
            </Field>
          </div>

          <Field label="Description" htmlFor="beat-description" error={fieldErrors.description}>
            <Textarea id="beat-description" value={form.description} onChange={(event) => update('description', event.target.value)} className="min-h-20" />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <FileInput
              id="beat-preview"
              label={editing ? 'Replace preview' : 'Audio preview'}
              accept="audio/*"
              file={files.preview}
              onChange={(file) => setFiles((current) => ({ ...current, preview: file }))}
              hint={editing ? 'Optional. MP3 or WAV, up to 60 MB.' : 'Required. MP3 or WAV, up to 60 MB.'}
              error={fieldErrors.preview}
            />
            <FileInput
              id="beat-cover"
              label="Cover image"
              accept="image/jpeg,image/png,image/webp,image/avif"
              file={files.cover}
              onChange={(file) => setFiles((current) => ({ ...current, cover: file }))}
              hint="Optional. JPG, PNG or WebP."
              error={fieldErrors.cover}
            />
            <FileInput
              id="beat-download"
              label="Download file"
              accept=".zip,.wav,.mp3,.flac,.aiff"
              file={files.download}
              onChange={(file) => setFiles((current) => ({ ...current, download: file }))}
              hint="Private. Released to paid orders only."
              error={fieldErrors.download}
            />
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <Checkbox id="beat-published" label="Published in the store" checked={form.isPublished} onChange={(event) => update('isPublished', event.target.checked)} />
            <Checkbox id="beat-featured" label="Featured" checked={form.isFeatured} onChange={(event) => update('isFeatured', event.target.checked)} />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save changes' : 'Create beat'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}
