import { Link } from 'react-router-dom'
import { DollarSign, MessageSquare, Music, ShoppingBag } from 'lucide-react'
import { Alert, PageHeader, Spinner, StatusBadge } from '../../components/ui'
import { formatDate, formatMoney } from '../../lib/format'
import { useResource } from '../../lib/useResource'
import type { AdminStats } from '../../types'

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string
  value: string
  detail?: string
  icon: typeof Music
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{label}</p>
        <Icon className="h-4 w-4 text-accent" aria-hidden />
      </div>
      <p className="mt-3 font-mono text-2xl font-semibold">{value}</p>
      {detail && <p className="mt-1 text-xs text-muted">{detail}</p>}
    </div>
  )
}

export default function Dashboard() {
  const { data: stats, error, loading } = useResource<AdminStats>('/api/admin/stats')

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner label="Loading the dashboard" />
      </div>
    )
  }

  if (!stats) return <Alert>{error ?? 'Could not load the dashboard.'}</Alert>

  const { counts } = stats

  return (
    <>
      <PageHeader title="Dashboard" description="A snapshot of the store." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue (paid)" value={formatMoney(counts.revenue)} icon={DollarSign} />
        <StatCard
          label="Orders"
          value={String(counts.orders)}
          detail={`${counts.pendingOrders} awaiting payment`}
          icon={ShoppingBag}
        />
        <StatCard
          label="Beats"
          value={String(counts.beats)}
          detail={`${counts.kits} kits · ${counts.services} services`}
          icon={Music}
        />
        <StatCard
          label="New inquiries"
          value={String(counts.newInquiries)}
          detail={`${counts.newInquiries === 1 ? '1 request' : `${counts.newInquiries} requests`} to answer`}
          icon={MessageSquare}
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">Recent orders</h2>
            <Link to="/admin/orders" className="text-sm text-accent hover:underline">
              View all
            </Link>
          </div>

          {stats.recentOrders.length === 0 ? (
            <p className="text-sm text-muted">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {stats.recentOrders.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-medium">{order.orderNumber}</p>
                    <p className="truncate text-xs text-muted">
                      {order.customerName} · {formatDate(order.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-sm">{formatMoney(order.total, order.currency)}</span>
                    <StatusBadge status={order.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">Recent inquiries</h2>
            <Link to="/admin/inquiries" className="text-sm text-accent hover:underline">
              View all
            </Link>
          </div>

          {stats.recentInquiries.length === 0 ? (
            <p className="text-sm text-muted">No inquiries yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {stats.recentInquiries.map((inquiry) => (
                <li key={inquiry.id} className="py-3">
                  <div className="flex items-center justify-between gap-4">
                    <p className="truncate text-sm font-medium">{inquiry.name}</p>
                    <StatusBadge status={inquiry.status} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{inquiry.message}</p>
                  <p className="mt-1 text-xs text-muted">
                    {inquiry.serviceName ?? 'General'} · {formatDate(inquiry.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
