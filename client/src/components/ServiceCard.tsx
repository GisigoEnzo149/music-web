import { ArrowRight, Check, Clock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatMoney } from '../lib/format'
import type { Service } from '../types'
import { Button } from './ui'

export function ServiceCard({ service }: { service: Service }) {
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6">
      <div>
        <h3 className="text-xl font-bold">{service.name}</h3>
        {service.description && <p className="mt-2 text-sm text-muted">{service.description}</p>}
      </div>

      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {service.priceFrom !== null && (
          <p className="font-mono text-2xl font-semibold">
            <span className="mr-1.5 font-sans text-xs font-normal uppercase tracking-wider text-muted">from</span>
            {formatMoney(service.priceFrom)}
            <span className="ml-1.5 font-sans text-xs font-normal text-muted">{service.priceUnit}</span>
          </p>
        )}
        {service.turnaroundDays !== null && (
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-muted">
            <Clock className="h-3.5 w-3.5" aria-hidden />
            {service.turnaroundDays === 1 ? '1 day' : `${service.turnaroundDays} days`}
          </p>
        )}
      </div>

      {service.features.length > 0 && (
        <ul className="space-y-2 text-sm">
          {service.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2 text-muted">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              {feature}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto pt-2">
        <Link to={`/services?service=${service.id}`}>
          <Button variant="outline" className="w-full">
            Request this
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    </article>
  )
}
