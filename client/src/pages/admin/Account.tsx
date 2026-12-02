import { useState, type FormEvent } from 'react'
import { Alert, Button, Field, Input, PageHeader } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { ApiError, api, errorMessage } from '../../lib/api'
import { checkPasswordStrength } from '../../../../shared/password-strength'

export default function AdminAccount() {
  const { user } = useAuth()
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSaved(false)
    setFieldErrors({})

    const problem = checkPasswordStrength(form.newPassword)
    if (problem) {
      setFieldErrors({ newPassword: problem })
      return
    }
    if (form.newPassword !== form.confirm) {
      setFieldErrors({ confirm: 'The passwords do not match.' })
      return
    }

    setSaving(true)
    try {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword }),
      })
      setSaved(true)
      setForm({ currentPassword: '', newPassword: '', confirm: '' })
    } catch (cause) {
      if (cause instanceof ApiError) {
        setFieldErrors(cause.fieldErrors)
        setError(cause.message)
      } else {
        setError(errorMessage(cause))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader title="Account" description="Your admin sign-in details." />

      <div className="mb-6 rounded-2xl border border-border bg-surface p-5">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Name</dt>
            <dd className="mt-0.5">{user?.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-muted">Email</dt>
            <dd className="mt-0.5">{user?.email}</dd>
          </div>
        </dl>
      </div>

      <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-2xl border border-border bg-surface p-5" noValidate>
        <h2 className="text-lg font-bold">Change password</h2>
        <p className="text-sm text-muted">Changing your password signs out every other device.</p>

        {error && <Alert>{error}</Alert>}
        {saved && <Alert tone="success">Your password has been changed.</Alert>}

        <Field label="Current password" htmlFor="current-password" error={fieldErrors.currentPassword}>
          <Input
            id="current-password"
            type="password"
            value={form.currentPassword}
            onChange={(event) => setForm((current) => ({ ...current, currentPassword: event.target.value }))}
            autoComplete="current-password"
            required
          />
        </Field>

        <Field
          label="New password"
          htmlFor="new-password"
          error={fieldErrors.newPassword}
          hint="At least 10 characters. Avoid common words."
        >
          <Input
            id="new-password"
            type="password"
            value={form.newPassword}
            onChange={(event) => setForm((current) => ({ ...current, newPassword: event.target.value }))}
            autoComplete="new-password"
            required
          />
        </Field>

        <Field label="Repeat new password" htmlFor="confirm-password" error={fieldErrors.confirm}>
          <Input
            id="confirm-password"
            type="password"
            value={form.confirm}
            onChange={(event) => setForm((current) => ({ ...current, confirm: event.target.value }))}
            autoComplete="new-password"
            required
          />
        </Field>

        <Button type="submit" loading={saving}>
          Update password
        </Button>
      </form>

      <p className="mt-4 text-sm text-muted">
        Forgotten the password? Stop the app and run <code className="font-mono text-text">npm run admin:reset</code>.
      </p>
    </div>
  )
}
