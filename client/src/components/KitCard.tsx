import { Check, ShoppingCart } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { formatBytes, formatMoney } from '../lib/format'
import type { Kit } from '../types'
import { CoverArt } from './CoverArt'
import { Button } from './ui'

export function KitCard({ kit }: { kit: Kit }) {
  const { add, has } = useCart()
  const inCart = has('kit', kit.id)

  const details = [kit.category, kit.sampleCount !== null ? `${kit.sampleCount} samples` : null, formatBytes(kit.fileSizeBytes)]
    .filter(Boolean)
    .join(' · ')

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface transition hover:border-accent/60">
      <div className="relative aspect-[4/3]">
        <CoverArt src={kit.coverUrl} title={kit.title} id={kit.id} />
        {kit.isFeatured && (
          <span className="absolute left-3 top-3 rounded-full bg-highlight px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-black">
            Featured
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="text-lg font-bold leading-snug">{kit.title}</h3>
          <p className="mt-1 font-mono text-xs uppercase tracking-wider text-muted">{details}</p>
        </div>

        {kit.description && <p className="text-sm text-muted">{kit.description}</p>}

        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <span className="font-mono text-base font-semibold">{formatMoney(kit.price)}</span>
          <Button
            size="sm"
            variant={inCart ? 'secondary' : 'primary'}
            onClick={() =>
              add({ kind: 'kit', id: kit.id, slug: kit.slug, title: kit.title, price: kit.price, coverUrl: kit.coverUrl })
            }
            disabled={inCart}
          >
            {inCart ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
            {inCart ? 'In cart' : 'Add'}
          </Button>
        </div>
      </div>
    </article>
  )
}
