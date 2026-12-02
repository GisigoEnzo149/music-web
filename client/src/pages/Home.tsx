import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Headphones, Pause, Play, ShieldCheck, Zap } from 'lucide-react'
import { BeatCard, Equaliser } from '../components/BeatCard'
import { CoverArt } from '../components/CoverArt'
import { KitCard } from '../components/KitCard'
import { ServiceCard } from '../components/ServiceCard'
import { Button, SectionHeading, Spinner } from '../components/ui'
import { usePlayer } from '../context/PlayerContext'
import { toTrack, type Track } from '../lib/track'
import { useResource } from '../lib/useResource'
import type { Beat, Kit, Service } from '../types'

const VALUE_PROPS = [
  { icon: Zap, title: 'Instant delivery', text: 'Download your files as soon as payment is confirmed.' },
  { icon: ShieldCheck, title: 'Royalty-free kits', text: 'Use every sound in your own releases.' },
  { icon: Headphones, title: 'Studio engineering', text: 'Mixing and mastering from the same studio.' },
]

function HeroBeat({ beat, queue }: { beat: Beat; queue: Track[] }) {
  const { play, toggle, current, isPlaying } = usePlayer()
  const isCurrent = current?.id === beat.id
  const active = isCurrent && isPlaying

  return (
    <div className="rounded-3xl border border-border bg-surface p-5 shadow-2xl">
      <div className="relative aspect-square overflow-hidden rounded-2xl">
        <CoverArt src={beat.coverUrl} title={beat.title} id={beat.id} />
        <button
          type="button"
          onClick={() => (isCurrent ? toggle() : play(toTrack(beat), queue))}
          aria-label={active ? `Pause ${beat.title}` : `Play ${beat.title}`}
          className="absolute bottom-4 right-4 flex h-16 w-16 items-center justify-center rounded-full bg-accent text-accent-contrast shadow-lg transition hover:scale-105"
        >
          {active ? <Pause className="h-7 w-7" /> : <Play className="ml-1 h-7 w-7" />}
        </button>
      </div>

      <div className="mt-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Featured beat</p>
          <h2 className="truncate text-2xl font-extrabold">{beat.title}</h2>
          <p className="font-mono text-xs uppercase tracking-wider text-muted">
            {beat.genre} · {beat.bpm} BPM · {beat.musicalKey}
          </p>
        </div>
        <Equaliser active={active} className="h-8" />
      </div>
    </div>
  )
}

export default function Home() {
  const beatsResource = useResource<Beat[]>('/api/beats?featured=true&limit=4')
  const kitsResource = useResource<Kit[]>('/api/kits')
  const servicesResource = useResource<Service[]>('/api/services')

  const beats = useMemo(() => beatsResource.data ?? [], [beatsResource.data])
  const kits = useMemo(() => (kitsResource.data ?? []).slice(0, 3), [kitsResource.data])
  const services = useMemo(() => (servicesResource.data ?? []).slice(0, 3), [servicesResource.data])
  const loading = beatsResource.loading || kitsResource.loading || servicesResource.loading

  const tracks = useMemo(() => beats.map(toTrack), [beats])
  const heroBeat = beats[0]

  return (
    <>
      <section className="relative overflow-hidden border-b border-border">
        <div className="bg-grid absolute inset-0 opacity-70" aria-hidden />
        <div
          className="absolute -top-40 left-1/2 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-accent/15 blur-3xl"
          aria-hidden
        />

        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:px-8 lg:py-28">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">Beats · Sound kits · Studio</p>
            <h1 className="mt-5 text-5xl font-extrabold uppercase leading-[0.95] sm:text-6xl lg:text-7xl">
              Sound is <span className="text-accent">my language.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Premium beats, handcrafted sound kits and studio-grade engineering, built for artists who want their sound
              to stand out.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/beats">
                <Button size="lg">
                  Browse beats
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/services">
                <Button size="lg" variant="outline">
                  Book the studio
                </Button>
              </Link>
            </div>

            <ul className="mt-12 grid gap-6 sm:grid-cols-3">
              {VALUE_PROPS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
                  <div>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="mt-1 text-sm text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </motion.div>

          {heroBeat && (
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="mx-auto w-full max-w-md"
            >
              <HeroBeat beat={heroBeat} queue={tracks} />
            </motion.div>
          )}
        </div>
      </section>

      {loading ? (
        <div className="flex justify-center py-24">
          <Spinner label="Loading the catalogue" />
        </div>
      ) : (
        <>
          {beats.length > 0 && (
            <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Catalogue"
                title="Featured beats"
                description="Preview any beat, then add it to your cart. Files are delivered once payment is confirmed."
                action={
                  <Link to="/beats" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
                    All beats
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                }
              />
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {beats.map((beat) => (
                  <BeatCard key={beat.id} beat={beat} queue={tracks} />
                ))}
              </div>
            </section>
          )}

          {kits.length > 0 && (
            <section className="border-y border-border bg-surface/50">
              <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
                <SectionHeading
                  eyebrow="Sound design"
                  title="Sound kits"
                  description="Drums, bass and loops, recorded and processed in the studio and cleared for commercial use."
                  action={
                    <Link to="/kits" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
                      All kits
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  }
                />
                <div className="grid gap-6 md:grid-cols-3">
                  {kits.map((kit) => (
                    <KitCard key={kit.id} kit={kit} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {services.length > 0 && (
            <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Studio"
                title="Work with me"
                description="From a single mix to a full production, every project gets the same attention to detail."
              />
              <div className="grid gap-6 md:grid-cols-3">
                {services.map((service) => (
                  <ServiceCard key={service.id} service={service} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <section className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div>
            <h2 className="text-3xl font-extrabold">Need a sound that does not exist yet?</h2>
            <p className="mt-2 max-w-xl text-muted">
              Tell me what you are working on and I will put together a custom beat or a studio plan.
            </p>
          </div>
          <Link to="/services">
            <Button size="lg">
              Start a project
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>
    </>
  )
}
