import { Disc } from 'lucide-react'
import { KitCard } from '../components/KitCard'
import { Alert, EmptyState, Spinner } from '../components/ui'
import { useResource } from '../lib/useResource'
import type { Kit } from '../types'

export default function Kits() {
  const { data: kits = [], error, loading } = useResource<Kit[]>('/api/kits')

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10">
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent">Sound design</p>
        <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">Sound kits</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Drums, bass and loops, recorded and processed in the studio. Every kit is royalty-free, so you can use the
          sounds in your own commercial releases.
        </p>
      </header>

      {error && <Alert>{error}</Alert>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading sound kits" />
        </div>
      ) : kits.length === 0 ? (
        <EmptyState
          icon={<Disc className="h-10 w-10" />}
          title="No sound kits yet"
          description="New kits are on the way."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {kits.map((kit) => (
            <KitCard key={kit.id} kit={kit} />
          ))}
        </div>
      )}
    </div>
  )
}
