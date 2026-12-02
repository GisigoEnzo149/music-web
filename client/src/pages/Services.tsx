import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { ServiceCard } from '../components/ServiceCard'
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from '../components/ui'
import { ApiError, api, errorMessage } from '../lib/api'
import { useResource } from '../lib/useResource'
import type { Service } from '../types'

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  serviceId: '',
  budget: '',
  preferredDate: '',
  message: '',
}

export default function Services() {
  const [searchParams] = useSearchParams()
  const { data: services = [], loading } = useResource<Service[]>('/api/services')
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, serviceId: searchParams.get('service') ?? '' }))
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  const update = (key: keyof typeof EMPTY_FORM, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setSent(false)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    setFieldErrors({})
    try {
      await api('/api/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          phone: form.phone || null,
          serviceId: form.serviceId || null,
          budget: form.budget ? Number(form.budget) : null,
          preferredDate: form.preferredDate || null,
          message: form.message,
        }),
      })
      setSent(true)
      setForm((current) => ({ ...current, budget: '', preferredDate: '', message: '' }))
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10">
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent">Studio</p>
        <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">Services</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Mixing, mastering and custom production. Pick a service or describe what you need, and you will get a reply
          with a plan and a price.
        </p>
      </header>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading services" />
        </div>
      ) : (
        services.length > 0 && (
          <div className="mb-16 grid gap-6 md:grid-cols-3">
            {services.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        )
      )}

      <section id="inquire" className="mx-auto max-w-2xl rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <h2 className="text-2xl font-extrabold">Request a quote</h2>
        <p className="mt-1 text-sm text-muted">Tell me about the project. I usually reply within two working days.</p>

        <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-5" noValidate>
          {error && <Alert>{error}</Alert>}
          {sent && (
            <Alert tone="success">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                Thanks, your request has been sent. I will get back to you by email.
              </span>
            </Alert>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Your name" htmlFor="inq-name" error={fieldErrors.name}>
              <Input
                id="inq-name"
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                autoComplete="name"
                required
              />
            </Field>
            <Field label="Email" htmlFor="inq-email" error={fieldErrors.email}>
              <Input
                id="inq-email"
                type="email"
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                autoComplete="email"
                required
              />
            </Field>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Phone (optional)" htmlFor="inq-phone" error={fieldErrors.phone}>
              <Input
                id="inq-phone"
                type="tel"
                value={form.phone}
                onChange={(event) => update('phone', event.target.value)}
                autoComplete="tel"
              />
            </Field>
            <Field label="Service" htmlFor="inq-service" error={fieldErrors.serviceId}>
              <Select id="inq-service" value={form.serviceId} onChange={(event) => update('serviceId', event.target.value)}>
                <option value="">Not sure yet</option>
                {services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Budget in USD (optional)" htmlFor="inq-budget" error={fieldErrors.budget}>
              <Input
                id="inq-budget"
                type="number"
                min={0}
                step="1"
                value={form.budget}
                onChange={(event) => update('budget', event.target.value)}
              />
            </Field>
            <Field label="Preferred date (optional)" htmlFor="inq-date" error={fieldErrors.preferredDate}>
              <Input
                id="inq-date"
                type="date"
                value={form.preferredDate}
                onChange={(event) => update('preferredDate', event.target.value)}
              />
            </Field>
          </div>

          <Field label="Project details" htmlFor="inq-message" error={fieldErrors.message}>
            <Textarea
              id="inq-message"
              value={form.message}
              onChange={(event) => update('message', event.target.value)}
              placeholder="What are you making? Share reference tracks, the number of songs and your deadline."
              required
            />
          </Field>

          <Button type="submit" size="lg" loading={submitting} className="w-full sm:w-auto">
            Send request
          </Button>
        </form>
      </section>
    </div>
  )
}
