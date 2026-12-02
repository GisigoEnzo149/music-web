import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { usePlayer } from '../context/PlayerContext'
import { formatDuration } from '../lib/format'
import { CoverArt } from './CoverArt'

const iconButton =
  'rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-40'

/** Sticky preview player. Appears once a beat has been played. */
export function PlayerBar() {
  const { current, isPlaying, currentTime, duration, volume, toggle, seek, next, previous, setVolume } = usePlayer()
  if (!current) return null

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6 lg:px-8">
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border">
          <CoverArt src={current.coverUrl} title={current.title} id={current.id} />
        </div>

        <div className="min-w-0 flex-1 sm:w-52 sm:flex-initial">
          <p className="truncate text-sm font-semibold">{current.title}</p>
          <p className="truncate font-mono text-[11px] uppercase tracking-wider text-muted">{current.subtitle}</p>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" onClick={previous} aria-label="Previous" className={iconButton}>
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggle}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-contrast transition hover:opacity-90"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </button>
          <button type="button" onClick={next} aria-label="Next" className={iconButton}>
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        <div className="hidden flex-1 items-center gap-3 sm:flex">
          <span className="w-10 text-right font-mono text-xs text-muted">{formatDuration(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Seek"
            className="h-1.5 flex-1 cursor-pointer"
          />
          <span className="w-10 font-mono text-xs text-muted">{formatDuration(duration)}</span>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          {volume > 0 ? <Volume2 className="h-4 w-4 text-muted" /> : <VolumeX className="h-4 w-4 text-muted" />}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label="Volume"
            className="h-1.5 w-24 cursor-pointer"
          />
        </div>
      </div>
    </div>
  )
}
