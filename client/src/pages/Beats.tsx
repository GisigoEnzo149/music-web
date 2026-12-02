import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Music, Search } from 'lucide-react'
import { BeatCard } from '../components/BeatCard'
import { Alert, Button, EmptyState, Field, Input, Select, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { toTrack } from '../lib/track'
import { useDebouncedValue } from '../lib/useDebouncedValue'
import { useResource } from '../lib/useResource'
import type { Beat } from '../types'

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'bpm_asc', label: 'BPM: slow to fast' },
  { value: 'bpm_desc', label: 'BPM: fast to slow' },
  { value: 'title', label: 'Title A–Z' },
]

export default function Beats() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [genres, setGenres] = useState<string[]>([])
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') ?? '')

  const genre = searchParams.get('genre') ?? ''
  const sort = searchParams.get('sort') ?? 'newest'
  const minBpm = searchParams.get('minBpm') ?? ''
  const maxBpm = searchParams.get('maxBpm') ?? ''
  const search = useDebouncedValue(searchInput, 300)

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    api<string[]>('/api/beats/genres')
      .then(setGenres)
      .catch(() => {
        // The filter simply lists no genres.
      })
  }, [])

  const query = useMemo(() => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (genre) params.set('genre', genre)
    if (sort) params.set('sort', sort)
    if (minBpm) params.set('minBpm', minBpm)
    if (maxBpm) params.set('maxBpm', maxBpm)
    return params.toString()
  }, [search, genre, sort, minBpm, maxBpm])

  const { data: beats = [], error, loading } = useResource<Beat[]>(`/api/beats?${query}`)
  const tracks = useMemo(() => beats.map(toTrack), [beats])
  const hasFilters = Boolean(search || genre || minBpm || maxBpm)

  const clearFilters = () => {
    setSearchInput('')
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-8">
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent">Catalogue</p>
        <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">Beats</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Preview any beat with the player, then add it to your cart. Every purchase includes the files listed on the
          beat.
        </p>
      </header>

      <div className="mb-8 grid gap-4 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Search" htmlFor="beat-search">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input
              id="beat-search"
              type="search"
              value={searchInput}
              placeholder="Title, genre…"
              onChange={(event) => setSearchInput(event.target.value)}
              className="pl-10"
            />
          </div>
        </Field>

        <Field label="Genre" htmlFor="beat-genre">
          <Select id="beat-genre" value={genre} onChange={(event) => setParam('genre', event.target.value)}>
            <option value="">All genres</option>
            {genres.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Min BPM" htmlFor="beat-min-bpm">
            <Input id="beat-min-bpm" type="number" min={40} max={300} value={minBpm} onChange={(event) => setParam('minBpm', event.target.value)} />
          </Field>
          <Field label="Max BPM" htmlFor="beat-max-bpm">
            <Input id="beat-max-bpm" type="number" min={40} max={300} value={maxBpm} onChange={(event) => setParam('maxBpm', event.target.value)} />
          </Field>
        </div>

        <Field label="Sort by" htmlFor="beat-sort">
          <Select id="beat-sort" value={sort} onChange={(event) => setParam('sort', event.target.value)}>
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>

        <div className="flex items-end">
          <Button variant="ghost" onClick={clearFilters} disabled={!hasFilters} className="w-full">
            Clear filters
          </Button>
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading beats" />
        </div>
      ) : beats.length === 0 ? (
        <EmptyState
          icon={<Music className="h-10 w-10" />}
          title="No beats match those filters"
          description={hasFilters ? 'Try a wider BPM range or clear the filters.' : 'New beats are on the way.'}
          action={hasFilters ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button> : undefined}
        />
      ) : (
        <>
          <p className="mb-4 font-mono text-xs uppercase tracking-wider text-muted">
            {beats.length} {beats.length === 1 ? 'beat' : 'beats'}
          </p>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {beats.map((beat) => (
              <BeatCard key={beat.id} beat={beat} queue={tracks} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
