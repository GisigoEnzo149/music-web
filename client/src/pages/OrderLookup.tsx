import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { PackageSearch } from 'lucide-react'
import { Button, Field, Input } from '../components/ui'
import { rememberOrderEmail } from '../lib/orders'

/** Lets a customer reopen an order with its number and the email used at checkout. */
export default function OrderLookup() {
  const navigate = useNavigate()
  const [orderNumber, setOrderNumber] = useState('')
  const [email, setEmail] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const reference = orderNumber.trim().toUpperCase()
    if (!reference || !email.trim()) return
    rememberOrderEmail(reference, email.trim())
    navigate(`/orders/${reference}`)
  }

  return (
    <div className="mx-auto max-w-md px-4 py-20 sm:px-6">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2 text-accent">
          <PackageSearch className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-extrabold">Find my order</h1>
        <p className="mt-1 text-sm text-muted">
          Enter the order number from your confirmation and the email you used at checkout.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Order number" htmlFor="lookup-number">
            <Input
              id="lookup-number"
              value={orderNumber}
              onChange={(event) => setOrderNumber(event.target.value)}
              placeholder="SKY-20261201-7Q2K9X"
              autoComplete="off"
              required
            />
          </Field>
          <Field label="Email" htmlFor="lookup-email">
            <Input
              id="lookup-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </Field>
          <Button type="submit" className="w-full">
            Open order
          </Button>
        </form>
      </div>
    </div>
  )
}
