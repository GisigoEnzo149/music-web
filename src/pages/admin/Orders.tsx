import { useState } from 'react'
import { ShoppingBag } from 'lucide-react'
import { Alert, EmptyState, PageHeader, Select, Spinner } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { formatDateTime, formatMoney } from '../../lib/format'
import { useResource } from '../../lib/useResource'
import type { Order, OrderStatus } from '../../types'

const STATUSES: OrderStatus[] = ['pending', 'paid', 'cancelled', 'refunded']

export default function AdminOrders() {
  const [status, setStatus] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const { data: orders = [], error, loading, reload } = useResource<Order[]>(
    `/api/admin/orders${status ? `?status=${status}` : ''}`,
  )

  const changeStatus = async (id: string, next: OrderStatus) => {
    setSavingId(id)
    setActionError(null)
    try {
      await api(`/api/admin/orders/${id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) })
      reload()
    } catch (cause) {
      setActionError(errorMessage(cause))
    } finally {
      setSavingId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Orders"
        description="Mark an order as paid once payment arrives; that unlocks the customer's downloads."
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
                {option}
              </option>
            ))}
          </Select>
        }
      />

      {(error || actionError) && <Alert>{error ?? actionError}</Alert>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading orders" />
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-10 w-10" />}
          title="No orders"
          description={status ? 'No orders with that status.' : 'Orders placed in the store will appear here.'}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b border-border text-left font-mono text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="px-4 py-3">
                    <p className="font-mono font-medium">{order.orderNumber}</p>
                    <p className="text-xs text-muted">{formatDateTime(order.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{order.customerName}</p>
                    <p className="text-xs text-muted">{order.customerEmail}</p>
                  </td>
                  <td className="px-4 py-3">
                    <ul className="space-y-1 text-sm">
                      {(order.items ?? []).map((item) => (
                        <li key={item.id} className="flex items-center gap-2">
                          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">{item.kind}</span>
                          {item.title}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-4 py-3 font-mono">{formatMoney(order.total, order.currency)}</td>
                  <td className="px-4 py-3">
                    <Select
                      value={order.status}
                      disabled={savingId === order.id}
                      onChange={(event) => void changeStatus(order.id, event.target.value as OrderStatus)}
                      aria-label={`Status for ${order.orderNumber}`}
                      className="w-36 py-1.5 text-xs"
                    >
                      {STATUSES.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </Select>
                    {order.paidAt && <p className="mt-1 text-xs text-muted">Paid {formatDateTime(order.paidAt)}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
