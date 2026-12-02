import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ShoppingBag, Trash2 } from 'lucide-react'
import { CoverArt } from '../components/CoverArt'
import { Alert, Button, EmptyState, Field, Input, Textarea } from '../components/ui'
import { useCart } from '../context/CartContext'
import { ApiError, api, errorMessage } from '../lib/api'
import { formatMoney } from '../lib/format'
import { rememberOrderEmail } from '../lib/orders'

export default function Cart() {
  const { items, remove, clear, total } = useCart()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', message: '' })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const checkout = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    setFieldErrors({})
    try {
      const order = await api<{ orderNumber: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: form.name,
          customerEmail: form.email,
          customerMessage: form.message || undefined,
          // Only the kind and id are sent. The server looks up the real price.
          items: items.map((item) => ({ kind: item.kind, id: item.id })),
        }),
      })
      rememberOrderEmail(order.orderNumber, form.email)
      clear()
      navigate(`/orders/${order.orderNumber}`)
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

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <EmptyState
          icon={<ShoppingBag className="h-10 w-10" />}
          title="Your cart is empty"
          description="Browse the catalogue and add a beat or a sound kit to get started."
          action={
            <Link to="/beats">
              <Button>Browse beats</Button>
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-4xl font-extrabold">Your cart</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={`${item.kind}-${item.id}`}
              className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-3"
            >
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                <CoverArt src={item.coverUrl} title={item.title} id={item.id} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{item.title}</p>
                <p className="font-mono text-xs uppercase tracking-wider text-muted">{item.kind}</p>
              </div>
              <span className="font-mono font-semibold">{formatMoney(item.price)}</span>
              <button
                type="button"
                onClick={() => remove(item.kind, item.id)}
                aria-label={`Remove ${item.title}`}
                className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>

        <div className="h-fit rounded-2xl border border-border bg-surface p-6">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">Total</span>
            <span className="font-mono text-2xl font-semibold">{formatMoney(total)}</span>
          </div>

          <p className="mt-3 text-sm text-muted">
            No card is charged on this page. Your order is saved with a reference number, and the downloads unlock once
            payment is confirmed.
          </p>

          <form onSubmit={(event) => void checkout(event)} className="mt-6 space-y-4" noValidate>
            {error && <Alert>{error}</Alert>}

            <Field label="Your name" htmlFor="cart-name" error={fieldErrors.customerName}>
              <Input
                id="cart-name"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                autoComplete="name"
                required
              />
            </Field>

            <Field
              label="Email"
              htmlFor="cart-email"
              error={fieldErrors.customerEmail}
              hint="You need this email to open your order again."
            >
              <Input
                id="cart-email"
                type="email"
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                autoComplete="email"
                required
              />
            </Field>

            <Field label="Note (optional)" htmlFor="cart-message" error={fieldErrors.customerMessage}>
              <Textarea
                id="cart-message"
                value={form.message}
                onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))}
                className="min-h-20"
              />
            </Field>

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              Place order
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}
