import { cn } from '../lib/cn'

const GRADIENTS = [
  'from-sky-400 via-blue-600 to-indigo-950',
  'from-amber-300 via-orange-500 to-rose-900',
  'from-emerald-300 via-teal-600 to-slate-950',
  'from-fuchsia-400 via-purple-600 to-slate-950',
  'from-rose-400 via-red-600 to-zinc-950',
  'from-cyan-300 via-sky-600 to-zinc-950',
]

function hash(value: string): number {
  let result = 0
  for (let index = 0; index < value.length; index++) {
    result = (result * 31 + value.charCodeAt(index)) >>> 0
  }
  return result
}

/**
 * Cover art. When an item has no uploaded image, a gradient is derived from
 * its id, so every item gets a stable, distinct look without any asset.
 */
export function CoverArt({
  src,
  title,
  id,
  className,
}: {
  src: string | null
  title: string
  id: string
  className?: string
}) {
  if (src) {
    return <img src={src} alt="" loading="lazy" className={cn('h-full w-full object-cover', className)} />
  }

  const gradient = GRADIENTS[hash(id) % GRADIENTS.length]
  return (
    <div
      aria-hidden
      className={cn(
        'flex h-full w-full items-end bg-linear-to-br p-3',
        gradient,
        className,
      )}
    >
      <span className="font-display text-base font-extrabold uppercase leading-none text-white/90">
        {title.split(' ').slice(0, 2).join(' ')}
      </span>
    </div>
  )
}
