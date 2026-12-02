import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Activity,
  Sliders,
  Mic2,
  Disc,
  Radio,
  Sparkles,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import { useStoreData } from '../contexts/StoreDataContext';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import SoundSculptureCanvas from '../components/visuals/SoundSculptureCanvas';
import BeatCard from '../components/public/BeatCard';
import KitCard from '../components/public/KitCard';
import LicensePickerModal from '../components/public/LicensePickerModal';
import SoundCloudEmbed from '../components/audio/SoundCloudEmbed';
import { formatRwf, updatePageMeta } from '../lib/formatters';

const DEFAULT_SECTION_ORDER = [
  { key: 'hero', enabled: true, label: 'Opening Hero' },
  { key: 'featured_beats', enabled: true, label: 'Enter the Sound (Featured Beats)' },
  { key: 'sound_library', enabled: true, label: 'The Sound Library (Kits)' },
  { key: 'about_editorial', enabled: true, label: 'Editorial Producer Introduction' },
  { key: 'engineering_services', enabled: true, label: 'Audio Engineering Services' },
  { key: 'studio_experience', enabled: true, label: 'Studio Experience Showcase' },
  { key: 'featured_music', enabled: true, label: 'Selected Releases' },
  { key: 'closing_cta', enabled: true, label: 'Closing Statement' },
];

export default function HomePage() {
  const { beats, kits, services, siteContent, settings, loading } = useStoreData();
  const { audioReactiveEnabled, toggleAudioReactive, playTrack } = useAudioPlayer();
  const [activeLicenseBeat, setActiveLicenseBeat] = useState(null);

  useEffect(() => {
    updatePageMeta({
      title: 'Sound Is My Language',
      description:
        'Enter the creative universe of A$AP Sky — immersive beat marketplace, curated digital sound library, and studio audio engineering.',
    });
  }, []);

  const hero = siteContent?.hero || {};
  const beatsSection = siteContent?.featured_beats_config || {};
  const kitsSection = siteContent?.sound_library_config || {};
  const aboutEditorial = siteContent?.about_editorial || {};
  const studioShowcase = siteContent?.studio_showcase || {};
  const featuredReleases = siteContent?.featured_releases || {};
  const closingCta = siteContent?.closing_cta || {};

  const orderedSections = useMemo(() => {
    const configured = siteContent?.homepage_sections;
    if (Array.isArray(configured) && configured.length > 0) {
      return configured.filter((s) => s.enabled !== false);
    }
    return DEFAULT_SECTION_ORDER;
  }, [siteContent]);

  const featuredBeats = useMemo(() => {
    const maxCount = Number(beatsSection.max_items) || 4;
    const pinned = beats.filter((b) => b.is_featured).sort((a, b) => a.featured_order - b.featured_order);
    const list = pinned.length > 0 ? pinned : beats;
    return list.slice(0, maxCount);
  }, [beats, beatsSection.max_items]);

  const featuredKits = useMemo(() => {
    const maxCount = Number(kitsSection.max_items) || 4;
    const pinned = kits.filter((k) => k.is_featured).sort((a, b) => a.featured_order - b.featured_order);
    const list = pinned.length > 0 ? pinned : kits;
    return list.slice(0, maxCount);
  }, [kits, kitsSection.max_items]);

  const renderSection = (sectionKey) => {
    switch (sectionKey) {
      case 'hero':
        return (
          <section
            key="hero"
            className="relative min-h-[88vh] flex items-center overflow-hidden studio-grid-bg border-b border-subtle-app"
          >
            {/* Optional Admin Background Image */}
            {hero.background_image && (
              <img
                src={hero.background_image}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
              />
            )}

            {/* Interactive 3D Sound Sculpture & Audio-Reactive Environment */}
            <SoundSculptureCanvas className="absolute inset-0 w-full h-full z-0" />

            <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 w-full">
              <div className="max-w-3xl">
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5 }}
                  className="inline-flex flex-wrap items-center gap-3 px-3.5 py-1.5 rounded-full glass-panel mb-7"
                >
                  <span className="w-2 h-2 rounded-full bg-violet-500 animate-pulse" />
                  <span className="font-mono-tech text-[11px] uppercase tracking-[0.24em] text-secondary-app">
                    {hero.eyebrow || 'A$AP SKY // PRODUCER • BEATMAKER • AUDIO ENGINEER'}
                  </span>
                  <button
                    type="button"
                    onClick={toggleAudioReactive}
                    className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono-tech text-[10px] transition ${
                      audioReactiveEnabled
                        ? 'bg-violet-600/30 text-violet-300 border border-violet-500/40'
                        : 'bg-elevated-app text-muted-app'
                    }`}
                  >
                    <Activity className="w-3 h-3" />
                    <span>{audioReactiveEnabled ? 'AUDIO-REACTIVE ON' : 'AUDIO-REACTIVE OFF'}</span>
                  </button>
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.08 }}
                  className="font-display font-extrabold text-5xl sm:text-7xl lg:text-[5.4rem] leading-[0.95] tracking-tight uppercase"
                >
                  {hero.headline ? (
                    hero.headline
                  ) : (
                    <>
                      SOUND IS MY <span className="accent-gradient-text">LANGUAGE.</span>
                    </>
                  )}
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.16 }}
                  className="mt-6 text-base sm:text-xl text-secondary-app max-w-xl leading-relaxed"
                >
                  {hero.description ||
                    'Beats, sound design and professional audio engineering. Built for artists who want their sound to stand out.'}
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.24 }}
                  className="mt-9 flex flex-wrap items-center gap-4"
                >
                  <Link
                    to={hero.primary_cta_link || '/beats'}
                    className="px-7 py-4 rounded-full bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm tracking-wide uppercase flex items-center gap-2.5 shadow-2xl shadow-violet-600/35 transition transform hover:-translate-y-0.5"
                  >
                    <span>{hero.primary_cta_text || 'EXPLORE BEATS'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <Link
                    to={hero.secondary_cta_link || '/bookings'}
                    className="px-7 py-4 rounded-full glass-panel hover:border-violet-500/50 text-primary-app font-semibold text-sm tracking-wide uppercase flex items-center gap-2 transition transform hover:-translate-y-0.5"
                  >
                    <span>{hero.secondary_cta_text || 'WORK WITH ME'}</span>
                  </Link>

                  {featuredBeats[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        playTrack({
                          uid: `beat-${featuredBeats[0].id}`,
                          beat_id: featuredBeats[0].id,
                          title: featuredBeats[0].title,
                          subtitle: `A$AP Sky • ${featuredBeats[0].bpm} BPM • ${featuredBeats[0].musical_key}`,
                          artwork_url: featuredBeats[0].artwork_url,
                          preview_audio_url: featuredBeats[0].preview_audio_url,
                          waveform_peaks: featuredBeats[0].waveform_peaks,
                          duration_seconds: featuredBeats[0].duration_seconds,
                          detail_path: `/beats/${featuredBeats[0].slug}`,
                        })
                      }
                      className="px-4 py-4 rounded-full border border-subtle-app hover:border-violet-500/50 text-xs font-mono-tech text-secondary-app hover:text-primary-app flex items-center gap-2 transition"
                    >
                      <Radio className="w-4 h-4 text-violet-400" />
                      <span>AUDITION FREQUENCY</span>
                    </button>
                  )}
                </motion.div>

                {/* Studio Telemetry Bar */}
                <div className="mt-14 pt-8 border-t border-subtle-app grid grid-cols-3 max-w-lg gap-6">
                  <div>
                    <div className="font-mono-tech text-xs text-muted-app uppercase">CATALOG</div>
                    <div className="font-display text-2xl font-bold mt-0.5">{beats.length} Beats</div>
                  </div>
                  <div>
                    <div className="font-mono-tech text-xs text-muted-app uppercase">SOUND DESIGN</div>
                    <div className="font-display text-2xl font-bold mt-0.5">{kits.length} Kits</div>
                  </div>
                  <div>
                    <div className="font-mono-tech text-xs text-muted-app uppercase">STUDIO</div>
                    <div className="font-display text-2xl font-bold mt-0.5">24-Bit WAV</div>
                  </div>
                </div>
              </div>

              {/* Scroll Indicator */}
              <div className="hidden sm:flex items-center gap-2 font-mono-tech text-[11px] text-muted-app uppercase tracking-widest mt-12">
                <ChevronDown className="w-4 h-4 text-violet-400 animate-bounce" />
                <span>Scroll to explore the environment</span>
              </div>
            </div>
          </section>
        );

      case 'featured_beats':
        return (
          <section key="featured_beats" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div>
                <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-3">
                  01 // CURATED INSTRUMENTALS
                </div>
                <h2 className="font-display font-extrabold text-3xl sm:text-5xl uppercase tracking-tight">
                  {beatsSection.heading || 'EXPLORE THE FREQUENCY.'}
                </h2>
                <p className="mt-3 text-secondary-app max-w-xl text-sm sm:text-base">
                  {beatsSection.subheading ||
                    'Audition studio-mixed instrumentals with real-time waveform seeking and instant multi-tier licensing.'}
                </p>
              </div>
              <Link
                to="/beats"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-subtle-app hover:border-violet-500/50 text-sm font-semibold self-start md:self-auto transition"
              >
                <span>Explore All Beats</span>
                <ArrowRight className="w-4 h-4 text-violet-400" />
              </Link>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="aspect-[4/5] rounded-2xl bg-surface-app border border-subtle-app animate-pulse"
                  />
                ))}
              </div>
            ) : featuredBeats.length === 0 ? (
              <div className="p-12 rounded-2xl bg-surface-app border border-subtle-app text-center text-secondary-app">
                Published beats will appear here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {featuredBeats.map((beat) => (
                  <BeatCard
                    key={beat.id}
                    beat={beat}
                    onSelectLicense={(b) => setActiveLicenseBeat(b)}
                  />
                ))}
              </div>
            )}
          </section>
        );

      case 'sound_library':
        return (
          <section
            key="sound_library"
            className="border-y border-subtle-app bg-secondary-app py-24 relative overflow-hidden"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
                <div>
                  <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-3">
                    02 // PRODUCER ARSENAL
                  </div>
                  <h2 className="font-display font-extrabold text-3xl sm:text-5xl uppercase tracking-tight">
                    {kitsSection.heading || 'THE SOUND LIBRARY'}
                  </h2>
                  <p className="mt-3 text-secondary-app max-w-xl text-sm sm:text-base">
                    {kitsSection.subheading ||
                      'Production tools, sounds and inspiration for your next record.'}
                  </p>
                </div>
                <Link
                  to="/kits"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-surface-app border border-subtle-app hover:border-violet-500/50 text-sm font-semibold self-start md:self-auto transition"
                >
                  <span>Browse Sound Kits</span>
                  <ArrowRight className="w-4 h-4 text-violet-400" />
                </Link>
              </div>

              {featuredKits.length === 0 ? (
                <div className="p-12 rounded-2xl bg-surface-app border border-subtle-app text-center text-secondary-app">
                  No sound kits published yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {featuredKits.map((kit) => (
                    <KitCard key={kit.id} kit={kit} />
                  ))}
                </div>
              )}
            </div>
          </section>
        );

      case 'about_editorial':
        return (
          <section key="about_editorial" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-5 relative">
                <div className="aspect-[4/5] rounded-3xl overflow-hidden border border-strong-app bg-surface-app shadow-2xl relative">
                  {aboutEditorial.portrait_url ? (
                    <img
                      src={aboutEditorial.portrait_url}
                      alt="A$AP Sky in the studio"
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-violet-900/40 via-zinc-900 to-black flex items-center justify-center">
                      <Disc className="w-20 h-20 text-violet-400/50" />
                    </div>
                  )}
                  <div className="absolute bottom-4 left-4 right-4 glass-panel rounded-2xl p-4">
                    <div className="font-mono-tech text-[11px] text-violet-400 uppercase">
                      SONIC ARCHITECTURE
                    </div>
                    <div className="text-sm font-semibold text-primary-app mt-0.5">
                      {aboutEditorial.caption || 'A$AP Sky — Production, Recording, Mixing & Mastering'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-6">
                <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400">
                  03 // THE PRODUCER BEHIND THE CONSOLE
                </div>
                <h2 className="font-display font-extrabold text-4xl sm:text-6xl leading-[0.98] uppercase">
                  {aboutEditorial.heading || 'BUILT FROM SOUND.'}
                </h2>
                <p className="text-base sm:text-lg text-secondary-app leading-relaxed">
                  {aboutEditorial.lead ||
                    'A$AP Sky operates at the intersection of modern beat production, custom sound design, and precision studio engineering. Every drum transient, low-end sub frequency, and vocal chain is sculpted with deliberate musicality.'}
                </p>
                <p className="text-sm sm:text-base text-muted-app leading-relaxed">
                  {aboutEditorial.body ||
                    'Whether developing custom instrumentals from scratch, curating royalty-free drum and loop kits for fellow producers, or engineering full vocal sessions from raw tracking through final master, the focus remains singular: records that translate with clarity and weight on every system.'}
                </p>

                <div className="pt-3 flex flex-wrap gap-3">
                  <span className="px-3.5 py-1.5 rounded-full bg-surface-app border border-subtle-app font-mono-tech text-xs">
                    ORIGINAL PRODUCTION
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full bg-surface-app border border-subtle-app font-mono-tech text-xs">
                    VOCAL RECORDING
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full bg-surface-app border border-subtle-app font-mono-tech text-xs">
                    ANALOG-HYBRID MIXING
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full bg-surface-app border border-subtle-app font-mono-tech text-xs">
                    PRECISION MASTERING
                  </span>
                </div>

                <div className="pt-4">
                  <Link
                    to="/about"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-violet-400 hover:text-violet-300"
                  >
                    <span>Read the Full Producer Profile</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        );

      case 'engineering_services':
        return (
          <section
            key="engineering_services"
            className="border-t border-subtle-app bg-secondary-app py-24"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-14">
                <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-3">
                  04 // AUDIO ENGINEERING — WORK WITH ME
                </div>
                <h2 className="font-display font-extrabold text-3xl sm:text-5xl uppercase tracking-tight">
                  MAKE SOMETHING DIFFERENT.
                </h2>
                <p className="mt-3 text-secondary-app text-sm sm:text-base leading-relaxed">
                  Book dedicated studio time or remote mixing and mastering tailored to your vocal and sonic direction.
                </p>
              </div>

              <div className="space-y-5">
                {services.map((svc, index) => {
                  const Icon = index === 0 ? Mic2 : index === 1 ? Sliders : Sparkles;
                  return (
                    <div
                      key={svc.id}
                      className="group rounded-3xl bg-surface-app border border-subtle-app hover:border-violet-500/45 p-6 sm:p-8 transition-all duration-300 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
                    >
                      <div className="lg:col-span-4 flex items-start gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-violet-600/15 border border-violet-500/35 flex items-center justify-center shrink-0">
                          <Icon className="w-6 h-6 text-violet-400" />
                        </div>
                        <div>
                          <div className="font-mono-tech text-xs text-muted-app">
                            0{index + 1} // STUDIO SERVICE
                          </div>
                          <h3 className="font-display text-2xl sm:text-3xl font-bold mt-0.5">
                            {svc.name}
                          </h3>
                          {svc.turnaround && (
                            <div className="font-mono-tech text-xs text-violet-400 mt-1">
                              {svc.turnaround}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="lg:col-span-5">
                        <p className="text-sm text-secondary-app leading-relaxed">
                          {svc.description}
                        </p>
                        {Array.isArray(svc.deliverables) && svc.deliverables.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {svc.deliverables.map((d, i) => (
                              <span
                                key={i}
                                className="px-2.5 py-1 rounded-md bg-elevated-app text-[11px] font-mono-tech text-secondary-app"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="lg:col-span-3 flex sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 pt-4 lg:pt-0 border-t lg:border-t-0 border-subtle-app">
                        <div className="lg:text-right">
                          <span className="block font-mono-tech text-[10px] uppercase text-muted-app">
                            Starting Rate
                          </span>
                          <span className="font-mono-tech text-lg font-bold text-primary-app">
                            {formatRwf(svc.starting_price_rwf)}
                          </span>
                        </div>
                        <Link
                          to={`/bookings?service=${encodeURIComponent(svc.name)}`}
                          className="px-5 py-2.5 rounded-full bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 transition"
                        >
                          <span>Book Session</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'studio_experience': {
        const photos = Array.isArray(studioShowcase.items) ? studioShowcase.items : [];
        if (photos.length === 0) return null;
        return (
          <section key="studio_experience" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24">
            <div className="max-w-2xl mb-12">
              <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-3">
                05 // INSIDE THE ROOM
              </div>
              <h2 className="font-display font-extrabold text-3xl sm:text-5xl uppercase tracking-tight">
                {studioShowcase.heading || 'THE STUDIO ENVIRONMENT'}
              </h2>
              <p className="mt-3 text-secondary-app text-sm sm:text-base">
                {studioShowcase.subheading ||
                  'Treated acoustics, vocal capture chains, tactile synthesis, and calibrated monitoring.'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {photos.map((item, idx) => (
                <figure
                  key={idx}
                  className={`group relative rounded-3xl overflow-hidden border border-subtle-app bg-surface-app ${
                    idx === 0 ? 'md:col-span-7 aspect-[16/10]' : idx === 1 ? 'md:col-span-5 aspect-[16/10] md:aspect-auto' : 'md:col-span-6 aspect-[16/10]'
                  }`}
                >
                  <img
                    src={item.image_url}
                    alt={item.title || 'A$AP Sky Studio'}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <figcaption className="absolute bottom-5 left-5 right-5">
                    <div className="font-mono-tech text-[10px] uppercase tracking-widest text-violet-300">
                      {item.tag || 'STUDIO ENVIRONMENT'}
                    </div>
                    <div className="font-display text-xl font-bold text-white mt-0.5">
                      {item.title}
                    </div>
                    {item.description && (
                      <p className="text-xs text-zinc-300 mt-1 max-w-md">{item.description}</p>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        );
      }

      case 'featured_music': {
        const releases = Array.isArray(featuredReleases.items) ? featuredReleases.items : [];
        if (releases.length === 0) return null;
        return (
          <section
            key="featured_music"
            className="border-t border-subtle-app bg-secondary-app py-24"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="mb-12">
                <div className="font-mono-tech text-xs uppercase tracking-[0.25em] text-violet-400 mb-3">
                  06 // SELECTED TRANSMISSIONS
                </div>
                <h2 className="font-display font-extrabold text-3xl sm:text-5xl uppercase">
                  {featuredReleases.heading || 'FEATURED PRODUCTIONS'}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {releases.map((rel, i) => (
                  <div
                    key={i}
                    className="rounded-2xl bg-surface-app border border-subtle-app p-6 flex flex-col gap-5"
                  >
                    <div className="flex items-start gap-4">
                      {rel.artwork_url && (
                        <img
                          src={rel.artwork_url}
                          alt={rel.title}
                          loading="lazy"
                          className="w-20 h-20 rounded-xl object-cover border border-subtle-app shrink-0"
                        />
                      )}
                      <div>
                        <div className="font-mono-tech text-xs text-violet-400">{rel.artist}</div>
                        <h3 className="font-display text-xl font-bold mt-0.5">{rel.title}</h3>
                        {rel.description && (
                          <p className="text-xs text-secondary-app mt-1.5 leading-relaxed">
                            {rel.description}
                          </p>
                        )}
                        {rel.streaming_url && (
                          <a
                            href={rel.streaming_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-400 hover:text-violet-300 mt-3"
                          >
                            <span>Listen on Streaming Platform</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                    {rel.soundcloud_url && (
                      <SoundCloudEmbed url={rel.soundcloud_url} displayMode="classic" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'closing_cta':
        return (
          <section key="closing_cta" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 pb-8">
            <div className="relative rounded-3xl overflow-hidden border border-strong-app bg-gradient-to-br from-violet-950/60 via-surface-app to-app p-8 sm:p-16 text-center">
              <div className="font-mono-tech text-xs uppercase tracking-[0.3em] text-violet-400 mb-4">
                READY FOR YOUR NEXT RECORD
              </div>
              <h2 className="font-display font-extrabold text-3xl sm:text-6xl uppercase max-w-3xl mx-auto leading-tight">
                {closingCta.heading || "LET'S CREATE SOMETHING THAT LASTS."}
              </h2>
              <p className="mt-4 text-sm sm:text-base text-secondary-app max-w-xl mx-auto">
                {closingCta.subheading ||
                  'License studio-ready beats, upgrade your production toolkit, or lock in your next recording, mixing, or mastering session.'}
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
                <Link
                  to="/beats"
                  className="px-6 py-3.5 rounded-full bg-violet-600 hover:bg-violet-500 text-white text-xs sm:text-sm font-semibold uppercase tracking-wider shadow-lg shadow-violet-600/30 transition"
                >
                  Explore Beats
                </Link>
                <Link
                  to="/kits"
                  className="px-6 py-3.5 rounded-full bg-surface-app border border-subtle-app hover:border-violet-500/50 text-xs sm:text-sm font-semibold uppercase tracking-wider transition"
                >
                  Browse Sound Kits
                </Link>
                <Link
                  to="/bookings"
                  className="px-6 py-3.5 rounded-full bg-surface-app border border-subtle-app hover:border-violet-500/50 text-xs sm:text-sm font-semibold uppercase tracking-wider transition"
                >
                  Book a Session
                </Link>
                <a
                  href={`mailto:${settings.contact_email || 'studio@asapsky.rw'}`}
                  className="px-6 py-3.5 rounded-full border border-subtle-app hover:border-violet-500/50 text-xs sm:text-sm font-semibold uppercase tracking-wider text-secondary-app hover:text-primary-app transition"
                >
                  Contact A$AP Sky
                </a>
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div>
      {orderedSections.map((sec) => renderSection(sec.key))}

      {activeLicenseBeat && (
        <LicensePickerModal
          beat={activeLicenseBeat}
          onClose={() => setActiveLicenseBeat(null)}
        />
      )}
    </div>
  );
}
