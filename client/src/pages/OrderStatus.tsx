import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { Download, Lock } from 'lucide-react'
import { Alert, Button, Field, Input, Spinner, StatusBadge } from '../components/ui'
import { ApiError, api, errorMessage } from '../lib/api'
import { formatDateTime, formatMoney } from '../lib/format'
import { getOrderEmail, rememberOrderEmail } from '../lib/orders'
import type { Order, OrderItem } from '../types'

interface OrderResponse {
  order: Order
  items: OrderItem[]
}

export default function OrderStatus() {
  const { orderNumber = '' } = useParams()
  const [email, setEmail] = useState(() => getOrderEmail(orderNumber) ?? '')
  const [data, setData] = useState<OrderResponse | null>(null)
  const [loading, setLoading] = useState(() => Boolean(getOrderEmail(orderNumber)))
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)

  // Reopen the order automatically when this browser already knows the email.
  useEffect(() => {
    const saved = getOrderEmail(orderNumber)
    if (!saved) return
    let cancelled = false
    api<OrderResponse>('/api/orders/lookup', {
      method: 'POST',
      body: JSON.stringify({ orderNumber, email: saved }),
    })
      .then((result) => {
        if (cancelled) return
        setData(result)
        setEmail(saved)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(errorMessage(cause))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [orderNumber])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const value = email.trim()
    if (!value) return
    setLoading(true)
    setError(null)
    try {
      const result = await api<OrderResponse>('/api/orders/lookup', {
        method: 'POST',
        body: JSON.stringify({ orderNumber, email: value }),
      })
      setData(result)
      rememberOrderEmail(orderNumber, value)
    } catch (cause) {
      setData(null)
      setError(errorMessage(cause))
    } finally {
      setLoading(false)
    }
  }

  const download = async (item: OrderItem) => {
    setDownloading(item.id)
    setError(null)
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}/items/${item.id}/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email }),
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null
        throw new ApiError(
          response.status,
          'download_failed',
          payload?.error?.message ?? 'The download failed.',
          null,
        )
      }

      const blob = await response.blob()
      const disposition = response.headers.get('content-disposition') ?? ''
      const fileName = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? item.title
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setDownloading(null)
    }
  }

  if (!data && loading) {
    return (
      <div className="flex justify-center py-28">
        <Spinner label="Loading your order" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 sm:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold">Order {orderNumber}</h1>
          <p className="mt-1 text-sm text-muted">Confirm the email used at checkout to see this order.</p>

          <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-4">
            {error && <Alert>{error}</Alert>}
            <Field label="Email" htmlFor="order-email">
              <Input
                id="order-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </Field>
            <Button type="submit" className="w-full">
              Show order
            </Button>
          </form>
        </div>
      </div>
    )
  }

  const { order, items } = data

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-muted">Order</p>
            <h1 className="mt-1 font-mono text-2xl font-bold sm:text-3xl">{order.orderNumber}</h1>
            <p className="mt-1 text-sm text-muted">Placed {formatDateTime(order.createdAt)}</p>
          </div>
          <StatusBadge status={order.status} />
        </div>

        {order.status === 'pending' && (
          <Alert tone="info">
            Payment is pending. Your downloads unlock as soon as payment is confirmed. Keep this order number: you need
            it, with your email, to open this page again.
          </Alert>
        )}
        {order.status === 'paid' && <Alert tone="success">Payment confirmed. Your files are ready to download.</Alert>}
        {error && <Alert>{error}</Alert>}

        <ul className="mt-6 divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{item.title}</p>
                <p className="font-mono text-xs uppercase tracking-wider text-muted">{item.kind}</p>
              </div>
              <span className="font-mono">{formatMoney(item.lineTotal, order.currency)}</span>
              {order.status === 'paid' && item.hasDownload && (
                <Button
                  size="sm"
                  variant="outline"
                  loading={downloading === item.id}
                  onClick={() => void download(item)}
                >
                  <Download className="h-4 w-4" />
                  Download
                </Button>
              )}
              {order.status === 'paid' && !item.hasDownload && (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <Lock className="h-3.5 w-3.5" aria-hidden />
                  No file attached
                </span>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
          <span className="text-sm text-muted">Total</span>
          <span className="font-mono text-2xl font-semibold">{formatMoney(order.total, order.currency)}</span>
        </div>
      </div>
    </div>
  )
}
