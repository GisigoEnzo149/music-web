import { Check, Pause, Play, ShoppingCart } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { usePlayer } from '../context/PlayerContext'
import { cn } from '../lib/cn'
import { formatMoney } from '../lib/format'
import { toTrack, type Track } from '../lib/track'
import type { Beat } from '../types'
import { CoverArt } from './CoverArt'
import { Button } from './ui'

export function BeatCard({ beat, queue }: { beat: Beat; queue: Track[] }) {
  const { play, toggle, current, isPlaying } = usePlayer()
  const { add, has } = useCart()

  const track = toTrack(beat)
  const isCurrent = current?.id === beat.id
  const inCart = has('beat', beat.id)

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface transition hover:border-accent/60">
      <div className="relative aspect-square">
        <CoverArt src={beat.coverUrl} title={beat.title} id={beat.id} />
        <button
          type="button"
          onClick={() => (isCurrent ? toggle() : play(track, queue))}
          aria-label={isCurrent && isPlaying ? `Pause ${beat.title}` : `Play ${beat.title}`}
          className="absolute inset-0 flex items-center justify-center bg-black/30 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-contrast shadow-lg">
            {isCurrent && isPlaying ? <Pause className="h-6 w-6" /> : <Play className="ml-0.5 h-6 w-6" />}
          </span>
        </button>
        {beat.isFeatured && (
          <span className="absolute left-3 top-3 rounded-full bg-highlight px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-black">
            Featured
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="text-lg font-bold leading-snug">{beat.title}</h3>
          <p className="mt-1 font-mono text-xs uppercase tracking-wider text-muted">
            {beat.genre} · {beat.bpm} BPM · {beat.musicalKey}
          </p>
        </div>

        {beat.description && <p className="line-clamp-2 text-sm text-muted">{beat.description}</p>}

        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <span className="font-mono text-base font-semibold">{formatMoney(beat.price)}</span>
          <Button
            size="sm"
            variant={inCart ? 'secondary' : 'primary'}
            onClick={() =>
              add({ kind: 'beat', id: beat.id, slug: beat.slug, title: beat.title, price: beat.price, coverUrl: beat.coverUrl })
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

/** Small animated equaliser shown next to the beat that is playing. */
export function Equaliser({ active, className }: { active: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex h-4 items-end gap-0.5', className)} aria-hidden>
      {[0, 150, 300, 75].map((delay) => (
        <span
          key={delay}
          className={cn('w-1 rounded-full bg-accent', active ? 'eq-bar h-full' : 'h-1')}
          style={active ? { animationDelay: `${delay}ms` } : undefined}
        />
      ))}
    </span>
  )
}
