import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { Alert, Button, Field, Input, Spinner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { ApiError, errorMessage } from '../../lib/api'
import { checkPasswordStrength } from '../../../../shared/password-strength'

export default function AdminLogin() {
  const { user, needsSetup, loading, login, setup } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!loading && user) navigate('/admin', { replace: true })
  }, [loading, user, navigate])

  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setFieldErrors({})

    if (needsSetup) {
      const problem = checkPasswordStrength(form.password)
      if (problem) {
        setFieldErrors({ password: problem })
        return
      }
      if (form.password !== form.confirm) {
        setFieldErrors({ confirm: 'The passwords do not match.' })
        return
      }
    }

    setSubmitting(true)
    try {
      if (needsSetup) await setup(form.fullName, form.email, form.password)
      else await login(form.email, form.password)
      navigate('/admin', { replace: true })
    } catch (cause) {
      if (cause instanceof ApiError) {
        setFieldErrors(cause.fieldErrors)
        setError(cause.message)
      } else {
        setError(errorMessage(cause))
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Checking your session" />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <Link to="/" className="mb-6 flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent font-display text-sm font-extrabold text-accent-contrast">
            S
          </span>
          <span className="font-display text-lg font-extrabold uppercase">A$AP Sky</span>
        </Link>

        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2 text-accent">
          <Lock className="h-5 w-5" />
        </div>

        <h1 className="text-2xl font-extrabold">{needsSetup ? 'Create your admin account' : 'Sign in'}</h1>
        <p className="mt-1 text-sm text-muted">
          {needsSetup
            ? 'This is the first run. Choose the email and password you will use to manage the site. This step is only offered once.'
            : 'Enter your admin email and password.'}
        </p>

        <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-4" noValidate>
          {error && <Alert>{error}</Alert>}

          {needsSetup && (
            <Field label="Your name" htmlFor="admin-name" error={fieldErrors.fullName}>
              <Input
                id="admin-name"
                value={form.fullName}
                onChange={(event) => update('fullName', event.target.value)}
                autoComplete="name"
                required
              />
            </Field>
          )}

          <Field label="Email" htmlFor="admin-email" error={fieldErrors.email}>
            <Input
              id="admin-email"
              type="email"
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              autoComplete="username"
              required
            />
          </Field>

          <Field
            label="Password"
            htmlFor="admin-password"
            error={fieldErrors.password}
            hint={needsSetup ? 'At least 10 characters. Avoid common words.' : undefined}
          >
            <Input
              id="admin-password"
              type="password"
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
              required
            />
          </Field>

          {needsSetup && (
            <Field label="Repeat password" htmlFor="admin-confirm" error={fieldErrors.confirm}>
              <Input
                id="admin-confirm"
                type="password"
                value={form.confirm}
                onChange={(event) => update('confirm', event.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
          )}

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            {needsSetup ? 'Create account' : 'Sign in'}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          <Link to="/" className="transition hover:text-text">
            Back to the site
          </Link>
        </p>
      </div>
    </div>
  )
}
