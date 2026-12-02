import { copyFile, mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { db } from '../lib/client.js'
import type { TableName } from './types.js'
import { logger } from '../lib/logger.js'
import { PRIVATE_UPLOADS_DIR, PROJECT_ROOT } from '../lib/paths.js'

/**
 * The catalogue the site ships with: six beats, two sound kits, four
 * engineering services, the words on the public pages, and the store
 * settings. It exists so a fresh installation shows a finished site instead
 * of empty screens, and every run of `npm run db:seed` skips content that is
 * already there.
 *
 * The audio and artwork live in client/public/media and are referenced from
 * there. Each product's private file (the master a buyer downloads) is
 * copied into uploads/private during seeding, so a purchase always has a
 * real file to release.
 */

/** The four licence tiers every beat starts with. */
const DEFAULT_BEAT_LICENSES = [
  {
    name: 'Basic MP3 Lease',
    tier_type: 'Basic',
    price_rwf: 25000,
    description: 'Lease for demos, mixtapes and non-profit use.',
    usage_permissions: 'Non-profit use, 50,000 audio streams.',
    commercial_permissions: 'No paid promotion.',
    streaming_limit: '50,000 streams',
    distribution_limit: '1 mixtape or free release',
    monetization_allowed: false,
    credit_requirement: 'Prod. by A$AP Sky',
    is_exclusive: false,
    delivery_formats: 'MP3',
    full_terms:
      'Lease grants non-exclusive rights for non-profit use. Producer credit required on every release.',
    is_enabled: true,
  },
  {
    name: 'Premium WAV Lease',
    tier_type: 'Premium',
    price_rwf: 55000,
    description: 'Lease with WAV stems for independent releases.',
    usage_permissions: 'Monetized distribution, 500,000 audio streams.',
    commercial_permissions: 'Monetized digital distribution permitted.',
    streaming_limit: '500,000 streams',
    distribution_limit: '25,000 physical copies',
    monetization_allowed: true,
    credit_requirement: 'Prod. by A$AP Sky',
    is_exclusive: false,
    delivery_formats: 'MP3 + WAV',
    full_terms:
      'Lease grants non-exclusive rights for monetized distribution within the stated limits. Producer credit required.',
    is_enabled: true,
  },
  {
    name: 'Unlimited Stems Pro',
    tier_type: 'Unlimited',
    price_rwf: 120000,
    description: 'Full stems with unlimited streaming and distribution.',
    usage_permissions: 'Unlimited monetized distribution and performance.',
    commercial_permissions: 'Unlimited monetized distribution, radio and performance.',
    streaming_limit: 'Unlimited',
    distribution_limit: 'Unlimited',
    monetization_allowed: true,
    credit_requirement: 'Prod. by A$AP Sky',
    is_exclusive: false,
    delivery_formats: 'MP3 + WAV + Stems',
    full_terms:
      'Non-exclusive unlimited use within the stated formats. Producer credit required. Beat may not be resold or registered as your own composition.',
    is_enabled: true,
  },
  {
    name: 'Exclusive Ownership Rights',
    tier_type: 'Exclusive',
    price_rwf: 450000,
    description: 'Full transfer of ownership. The beat is retired from the store.',
    usage_permissions: 'Full ownership transfer, unlimited use.',
    commercial_permissions: 'Unlimited commercial use including registration.',
    streaming_limit: 'Unlimited',
    distribution_limit: 'Unlimited',
    monetization_allowed: true,
    credit_requirement: 'Producer credit negotiable',
    is_exclusive: true,
    delivery_formats: 'MP3 + WAV + Stems + Trackout',
    full_terms:
      'Full transfer of ownership. The beat is removed from sale and no further licences are issued. Contract provided on purchase.',
    is_enabled: true,
  },
]

/** A stable pseudo-random waveform, so the shape is the same on every seed. */
function peaks(seed: string, count = 96): number[] {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const values: number[] = []
  for (let i = 0; i < count; i += 1) {
    hash ^= hash << 13
    hash ^= hash >>> 17
    hash ^= hash << 5
    const wobble = (hash >>> 0) / 4294967295
    const envelope = 0.35 + 0.65 * Math.sin((i / count) * Math.PI)
    values.push(Math.round((0.18 + wobble * 0.82) * envelope * 1000) / 1000)
  }
  return values
}

interface DemoBeat {
  title: string
  slug: string
  genre: string
  subgenre: string
  bpm: number
  musical_key: string
  duration_seconds: number
  mood: string
  description: string
  tags: string[]
  artwork: string
  preview: string
  is_featured: boolean
  featured_order: number
  play_count: number
}

const DEMO_BEATS: DemoBeat[] = [
  {
    title: 'Kigali Afterhours',
    slug: 'kigali-afterhours',
    genre: 'Trap',
    subgenre: 'Melodic Trap',
    bpm: 142,
    musical_key: 'F# Minor',
    duration_seconds: 18,
    mood: 'Nocturnal',
    description:
      'Late-night keys over a rolling 808. Written on the last train out of the city, mixed for artists who record after midnight.',
    tags: ['melodic', 'night', '808'],
    artwork: 'kigali-afterhours.jpg',
    preview: 'kigali-afterhours.wav',
    is_featured: true,
    featured_order: 1,
    play_count: 412,
  },
  {
    title: 'Obsidian Frequency',
    slug: 'obsidian-frequency',
    genre: 'Drill',
    subgenre: 'African Drill',
    bpm: 144,
    musical_key: 'C Minor',
    duration_seconds: 18,
    mood: 'Dark',
    description:
      'Sliding bells, minor-key pads and a bass line built for cold delivery. Heavy on headphones, controlled on monitors.',
    tags: ['drill', 'dark', 'bells'],
    artwork: 'obsidian-frequency.png',
    preview: 'obsidian-frequency.wav',
    is_featured: true,
    featured_order: 2,
    play_count: 356,
  },
  {
    title: 'Monolith Protocol',
    slug: 'monolith-protocol',
    genre: 'Ambient',
    subgenre: 'Cinematic',
    bpm: 92,
    musical_key: 'D Minor',
    duration_seconds: 18,
    mood: 'Cinematic',
    description:
      'Slow-moving textures and distant choir layers for intros, trailers and the space between verses.',
    tags: ['cinematic', 'texture', 'slow'],
    artwork: 'nocturne-monolith.png',
    preview: 'monolith-protocol.wav',
    is_featured: true,
    featured_order: 3,
    play_count: 289,
  },
  {
    title: 'Ultraviolet Drift',
    slug: 'ultraviolet-drift',
    genre: 'Afrobeats',
    subgenre: 'Amapiano',
    bpm: 112,
    musical_key: 'A Major',
    duration_seconds: 18,
    mood: 'Warm',
    description:
      'Log-drum grooves and sunlit chords with room for a hook. Built for the dance floor and the drive home.',
    tags: ['afrobeats', 'amapiano', 'groove'],
    artwork: 'ultraviolet-drift.jpg',
    preview: 'ultraviolet-drift.wav',
    is_featured: false,
    featured_order: 0,
    play_count: 507,
  },
  {
    title: 'Analog Prism',
    slug: 'analog-prism',
    genre: 'Boom Bap',
    subgenre: 'Soulful',
    bpm: 94,
    musical_key: 'G Minor',
    duration_seconds: 14,
    mood: 'Soulful',
    description:
      'Dusty Rhodes chords, tape saturation and a swing you can lean on. For MCs who write in one take.',
    tags: ['boom-bap', 'soul', 'rhodes'],
    artwork: 'analog-prism-loops.jpg',
    preview: 'analog-prism-demo.wav',
    is_featured: false,
    featured_order: 0,
    play_count: 198,
  },
  {
    title: 'Titanium Drums',
    slug: 'titanium-drums',
    genre: 'Trap',
    subgenre: 'Drum Forward',
    bpm: 150,
    musical_key: 'E Minor',
    duration_seconds: 14,
    mood: 'Aggressive',
    description:
      'Hard-hitting drum programming with a stripped arrangement, left open for your top line.',
    tags: ['drums', 'hard', 'open'],
    artwork: 'titanium-drum-vault.png',
    preview: 'titanium-drums-demo.wav',
    is_featured: false,
    featured_order: 0,
    play_count: 264,
  },
]

interface DemoKit {
  title: string
  slug: string
  category_name: string
  price_rwf: number
  description: string
  short_description: string
  contents: string[]
  sample_count: number
  file_size_label: string
  artwork: string
  demo: string
  is_featured: boolean
  featured_order: number
}

const DEMO_KITS: DemoKit[] = [
  {
    title: 'Subzero 808 Arsenal',
    slug: 'subzero-808-arsenal',
    category_name: '808 & Bass',
    price_rwf: 18000,
    description:
      'Eighty tuned 808s with the glide and distortion already dialled in, plus the kick and clap layers used on the A$AP Sky reference mixes.',
    short_description: '80 tuned 808s, kicks and claps built for low-end control.',
    contents: ['80 x 808 one-shots', '24 x Kicks', '16 x Claps & Snares', '8 x Bonus patterns (MIDI)'],
    sample_count: 128,
    file_size_label: '412 MB',
    artwork: 'subzero-808-arsenal.jpg',
    demo: 'titanium-drums-demo.wav',
    is_featured: true,
    featured_order: 1,
  },
  {
    title: 'Velvet MIDI Chords',
    slug: 'velvet-midi-chords',
    category_name: 'MIDI & Chords',
    price_rwf: 12000,
    description:
      'Progressions and top lines that sit in the pocket: minor 7ths, extended voicings and humanised timing, ready to drag into any DAW.',
    short_description: 'Soulful progressions and melodies, humanised and DAW-ready.',
    contents: ['60 x Chord progressions (MIDI)', '40 x Melody loops (MIDI)', 'Scale charts (PDF)'],
    sample_count: 100,
    file_size_label: '96 MB',
    artwork: 'velvet-midi-chords.jpg',
    demo: 'ultraviolet-drift.wav',
    is_featured: true,
    featured_order: 2,
  },
]

const DEMO_CATEGORIES = [
  { name: '808 & Bass', type: 'kit', description: '808s, sub bass and low-end one-shots.', sort_order: 1 },
  { name: 'Drum Kits', type: 'kit', description: 'Kicks, snares, hats and percussion.', sort_order: 2 },
  { name: 'MIDI & Chords', type: 'kit', description: 'Progressions, melodies and MIDI loops.', sort_order: 3 },
  { name: 'Loops & Textures', type: 'kit', description: 'Melodic loops, atmospheres and FX.', sort_order: 4 },
  { name: 'Trap', type: 'beat_genre', description: 'Trap and melodic trap instrumentals.', sort_order: 1 },
  { name: 'Afrobeats', type: 'beat_genre', description: 'Afrobeats, amapiano and dancehall.', sort_order: 2 },
  { name: 'Boom Bap', type: 'beat_genre', description: 'Soulful, sample-driven head-nod music.', sort_order: 3 },
  { name: 'Ambient', type: 'beat_genre', description: 'Cinematic and ambient compositions.', sort_order: 4 },
  { name: 'Drill', type: 'beat_genre', description: 'Drill and African drill instrumentals.', sort_order: 5 },
]

const DEMO_SERVICES = [
  {
    name: 'Recording',
    tagline: 'Capture it properly the first time.',
    description:
      'Vocal and instrument recording in a treated room with a signal chain chosen for your voice. Includes a rough comp before you leave.',
    deliverables: ['Engineered session', 'Rough vocal comp', 'Raw session files'],
    turnaround: 'Same day',
    starting_price_rwf: 40000,
    image_url: '/media/studio/vocal-chain-booth.jpg',
    sort_order: 1,
  },
  {
    name: 'Mixing',
    tagline: 'Balance, depth and intent.',
    description:
      'Full mix of your stems with revision rounds, tuned to translate from phone speakers to club systems.',
    deliverables: ['Stereo mix (WAV + MP3)', 'Two revision rounds', 'Instrumental & TV versions on request'],
    turnaround: '3–5 days',
    starting_price_rwf: 120000,
    image_url: '/media/studio/mixing-console.jpg',
    sort_order: 2,
  },
  {
    name: 'Mastering',
    tagline: 'Loud where it matters, dynamic where it counts.',
    description:
      'Mastering for streaming, radio and vinyl-ready delivery, with reference checks against the current charts.',
    deliverables: ['Streaming master', 'Instrumental master', 'DDP or WAV on request'],
    turnaround: '24–48 hours',
    starting_price_rwf: 60000,
    image_url: '/media/studio/mastering-workstation.jpg',
    sort_order: 3,
  },
  {
    name: 'Production',
    tagline: 'From voice note to finished beat.',
    description:
      'Custom production, co-writing and topline sessions. You leave with a beat that is yours alone.',
    deliverables: ['Custom instrumental', 'Stems and trackouts', 'One revision pass'],
    turnaround: '1–2 weeks',
    starting_price_rwf: 250000,
    image_url: '/media/studio/asap-sky-portrait.jpg',
    sort_order: 4,
  },
]

const SITE_CONTENT: Record<string, unknown> = {
  hero: {
    eyebrow: 'A$AP SKY // PRODUCER • BEATMAKER • AUDIO ENGINEER',
    headline: 'SOUND IS MY LANGUAGE.',
    description:
      'Immersive beats, curated sound kits and precision audio engineering from a Kigali studio — built for artists who move with intent.',
    primary_cta_text: 'EXPLORE BEATS',
    primary_cta_link: '/beats',
    secondary_cta_text: 'WORK WITH ME',
    secondary_cta_link: '/bookings',
    background_image: '/media/studio/mixing-console.jpg',
  },
  featured_beats_config: {
    heading: 'EXPLORE THE FREQUENCY.',
    subheading: 'Six sessions from the archive. Every licence is written in plain language, delivered instantly.',
    max_items: 4,
  },
  sound_library_config: {
    heading: 'THE SOUND LIBRARY',
    subheading: 'Drum kits, 808s and MIDI packs built in the same room as the beats.',
    max_items: 4,
  },
  about_editorial: {
    heading: 'BUILT FROM SOUND.',
    lead: 'I make records the way I was taught to listen: start with the low end, leave air around the vocal, and never add a sound that does not earn its place.',
    body: 'A$AP Sky is a producer and audio engineer based in Kigali, working across trap, afrobeats, drill and cinematic score. My sessions are built for artists who want a finished record, not a folder of rough mixes — from the first reference track to the master that ships.',
    caption: 'A$AP Sky — Production, Recording, Mixing & Mastering',
    portrait_url: '/media/studio/asap-sky-portrait.jpg',
  },
  studio_showcase: {
    heading: 'THE STUDIO ENVIRONMENT',
    subheading: 'Where the work happens — treated rooms, honest monitoring and a chain that stays out of the way.',
    items: [
      {
        image_url: '/media/studio/mixing-console.jpg',
        title: 'Control Room',
        tag: 'MIXING',
        description: 'Hybrid console and in-the-box recall, tuned for long sessions without ear fatigue.',
      },
      {
        image_url: '/media/studio/mastering-workstation.jpg',
        title: 'Mastering Suite',
        tag: 'MASTERING',
        description: 'Reference monitoring and metering checked against club, radio and streaming targets.',
      },
      {
        image_url: '/media/studio/vocal-chain-booth.jpg',
        title: 'Vocal Booth',
        tag: 'RECORDING',
        description: 'Treated booth with a warm chain that keeps takes intimate and clean.',
      },
      {
        image_url: '/media/studio/asap-sky-portrait.jpg',
        title: 'The Engineer',
        tag: 'A$AP SKY',
        description: 'Every session is tracked, mixed and mastered by the same ears from start to finish.',
      },
    ],
  },
  featured_releases: {
    heading: 'FEATURED PRODUCTIONS',
    items: [
      {
        title: 'Kigali Afterhours',
        artist: 'A$AP Sky',
        description: 'The title track from the late-night sessions — melodic trap over a rolling 808.',
        streaming_url: 'https://open.spotify.com/',
        soundcloud_url: '',
        artwork_url: '/media/artwork/kigali-afterhours.jpg',
      },
      {
        title: 'Ultraviolet Drift',
        artist: 'A$AP Sky',
        description: 'Amapiano-leaning grooves built for the dance floor and the drive home.',
        streaming_url: 'https://open.spotify.com/',
        soundcloud_url: '',
        artwork_url: '/media/artwork/ultraviolet-drift.jpg',
      },
      {
        title: 'Monolith Protocol',
        artist: 'A$AP Sky',
        description: 'Cinematic textures for intros, trailers and the space between verses.',
        streaming_url: 'https://open.spotify.com/',
        soundcloud_url: '',
        artwork_url: '/media/artwork/nocturne-monolith.png',
      },
    ],
  },
  closing_cta: {
    heading: "LET'S CREATE SOMETHING THAT LASTS.",
    subheading: 'Book a session, license a beat, or send the stems. The reply comes from the studio, not a queue.',
    footer_description: 'Independent music production and audio engineering from Kigali, Rwanda.',
  },
  homepage_sections: [
    { key: 'hero', enabled: true, label: 'Opening Hero' },
    { key: 'featured_beats', enabled: true, label: 'Enter the Sound (Featured Beats)' },
    { key: 'sound_library', enabled: true, label: 'The Sound Library (Kits)' },
    { key: 'about_editorial', enabled: true, label: 'Editorial Producer Introduction' },
    { key: 'engineering_services', enabled: true, label: 'Audio Engineering Services' },
    { key: 'studio_experience', enabled: true, label: 'Studio Experience Showcase' },
    { key: 'featured_music', enabled: true, label: 'Selected Releases' },
    { key: 'closing_cta', enabled: true, label: 'Closing Statement' },
  ],
  about_page: {
    headline: 'BUILT FROM SOUND. ENGINEERED FOR IMPACT.',
    introduction:
      'A$AP Sky is a producer and audio engineer working out of Kigali, building records for artists who care how they sound on every system.',
    production_background:
      'Started with a laptop and a pair of headphones in a dorm room, learned the hard way which sounds survive a car test, and never stopped chasing the ones that do.',
    engineering_experience:
      'Years of mixing and mastering across trap, afrobeats, drill and score — sessions that ran from voice notes to mastered singles, on stages and in studios across East Africa.',
    creative_interests:
      'Low end you feel before you hear it, vocal chains that stay out of the way, and the moment a rough mix suddenly sounds like a record.',
    hero_image: '/media/studio/mastering-workstation.jpg',
  },
}

const SITE_SETTINGS = {
  brand_name: 'A$AP Sky',
  tagline: 'Independent Music Producer & Audio Engineer',
  currency: 'RWF',
  timezone: 'Africa/Kigali',
  contact_email: 'studio@asapsky.rw',
  contact_phone: '+250 788 000 000',
  location: 'Kigali, Rwanda',
  socials: {
    Instagram: 'https://instagram.com/',
    YouTube: 'https://youtube.com/',
    SoundCloud: 'https://soundcloud.com/',
  },
  promotional_banner: {
    enabled: false,
    text: 'New sound kit dropping soon — join the list at the studio.',
  },
  booking_notice:
    'All sessions require administrative confirmation. A booking request is not a confirmed appointment until approved.',
  download_expiry_hours: 168,
  max_download_attempts: 5,
}

/** Copies a file that ships with the app into an uploads bucket. */
async function placePrivateFile(relativePath: string, sourceMediaPath: string): Promise<number> {
  const source = path.join(PROJECT_ROOT, 'client', 'public', 'media', sourceMediaPath)
  const target = path.join(PRIVATE_UPLOADS_DIR, relativePath)
  await mkdir(path.dirname(target), { recursive: true })
  await copyFile(source, target)
  const stats = await stat(target)
  return stats.size
}

async function countRows(table: TableName): Promise<number> {
  const result = await db.from(table).select('id').limit(1)
  return result.data?.length ?? 0
}

/**
 * Inserts the demo catalogue when the tables are empty. Returns true when
 * something was written.
 */
export async function seedDemoContent(): Promise<boolean> {
  if ((await countRows('beats')) > 0) {
    logger.info('Catalogue already has beats — skipping demo content')
    return false
  }

  const nowIso = new Date().toISOString()
  let mediaSequence = 0
  const mediaRows: Record<string, unknown>[] = []

  const registerMedia = (
    filename: string,
    category: string,
    storagePath: string,
    isPrivate: boolean,
    publicUrl: string | null,
    associatedType: string | null,
    associatedId: number | null,
    associatedTitle: string | null,
    sizeBytes: number,
  ) => {
    mediaSequence += 1
    mediaRows.push({
      filename,
      storage_bucket: isPrivate ? 'asap-private' : 'asap-public',
      storage_path: storagePath,
      public_url: publicUrl,
      media_category: category,
      mime_type: filename.endsWith('.wav')
        ? 'audio/wav'
        : filename.endsWith('.png')
          ? 'image/png'
          : filename.endsWith('.mp4')
            ? 'video/mp4'
            : 'image/jpeg',
      size_bytes: sizeBytes,
      is_private: isPrivate,
      associated_type: associatedType,
      associated_id: associatedId,
      associated_title: associatedTitle,
      created_at: new Date(Date.now() - mediaSequence * 1000).toISOString(),
    })
  }

  // -----------------------------------------------------------------------
  // Beats and their licence tiers
  // -----------------------------------------------------------------------
  for (const beat of DEMO_BEATS) {
    const startingPrice = Math.min(...DEFAULT_BEAT_LICENSES.map((license) => license.price_rwf))
    const { data: created, error } = await db
      .from('beats')
      .insert({
        title: beat.title,
        slug: beat.slug,
        producer_name: 'A$AP Sky',
        description: beat.description,
        genre: beat.genre,
        subgenre: beat.subgenre,
        bpm: beat.bpm,
        musical_key: beat.musical_key,
        duration_seconds: beat.duration_seconds,
        duration_label: `0:${String(beat.duration_seconds).padStart(2, '0')}`,
        mood: beat.mood,
        tags: beat.tags,
        artwork_url: `/media/artwork/${beat.artwork}`,
        preview_audio_url: `/media/previews/${beat.preview}`,
        waveform_peaks: peaks(beat.slug),
        audio_source: 'native',
        soundcloud_url: '',
        soundcloud_embed_enabled: false,
        soundcloud_display_mode: 'visual',
        private_master_path: `beats/${beat.slug}-master.wav`,
        private_master_filename: `${beat.title} — Master.wav`,
        private_master_size: 0,
        private_additional_files: [],
        starting_price_rwf: startingPrice,
        is_featured: beat.is_featured,
        featured_order: beat.featured_order,
        is_available: true,
        is_exclusive_sold: false,
        status: 'published',
        play_count: beat.play_count,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single()
    if (error || !created) throw error || new Error(`Could not seed beat ${beat.slug}`)

    // The file a buyer downloads: the preview audio stands in as the master
    // until a real master is uploaded through the media library.
    const masterSize = await placePrivateFile(`beats/${beat.slug}-master.wav`, `previews/${beat.preview}`)
    await db.from('beats').update({ private_master_size: masterSize }).eq('id', created.id)

    await db.from('beat_licenses').insert(
      DEFAULT_BEAT_LICENSES.map((license, index) => ({
        beat_id: created.id,
        ...license,
        delivery_file_keys: [],
        is_sold: false,
        sort_order: index,
        created_at: nowIso,
      })),
    )

    registerMedia(
      beat.artwork,
      'artwork',
      `artwork/${beat.artwork}`,
      false,
      `/media/artwork/${beat.artwork}`,
      'beat',
      created.id,
      beat.title,
      0,
    )
    registerMedia(
      `${beat.slug}-master.wav`,
      'beat_master',
      `beats/${beat.slug}-master.wav`,
      true,
      null,
      'beat',
      created.id,
      beat.title,
      masterSize,
    )
  }

  // -----------------------------------------------------------------------
  // Sound kits
  // -----------------------------------------------------------------------
  for (const kit of DEMO_KITS) {
    const { data: created, error } = await db
      .from('sound_kits')
      .insert({
        title: kit.title,
        slug: kit.slug,
        creator: 'A$AP Sky',
        category_id: null,
        category_name: kit.category_name,
        subcategory: '',
        short_description: kit.short_description,
        description: kit.description,
        price_rwf: kit.price_rwf,
        artwork_url: `/media/artwork/${kit.artwork}`,
        demo_audio_url: `/media/previews/${kit.demo}`,
        demo_waveform_peaks: peaks(kit.slug),
        demo_duration_seconds: kit.slug === 'subzero-808-arsenal' ? 14 : 18,
        private_files: [],
        contents_list: kit.contents,
        sample_count: kit.sample_count,
        file_formats: '24-Bit WAV, MIDI',
        compatibility: 'All Major DAWs (FL Studio, Ableton, Logic Pro)',
        file_size_label: kit.file_size_label,
        version: '1.0',
        tags: ['kit', kit.category_name.toLowerCase()],
        is_featured: kit.is_featured,
        featured_order: kit.featured_order,
        is_available: true,
        status: 'published',
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single()
    if (error || !created) throw error || new Error(`Could not seed kit ${kit.slug}`)

    // The archive a buyer downloads: the demo audio stands in until a real
    // archive is uploaded through the media library.
    const archivePath = `kits/${kit.slug}-archive.wav`
    const archiveSize = await placePrivateFile(archivePath, `previews/${kit.demo}`)
    const privateFile = {
      path: archivePath,
      filename: `${kit.title} — Archive.wav`,
      size: archiveSize,
      group_label: 'Full Archive',
    }
    await db.from('sound_kits').update({ private_files: [privateFile] }).eq('id', created.id)

    registerMedia(
      kit.artwork,
      'artwork',
      `artwork/${kit.artwork}`,
      false,
      `/media/artwork/${kit.artwork}`,
      'kit',
      created.id,
      kit.title,
      0,
    )
    registerMedia(
      `${kit.slug}-archive.wav`,
      'kit_archive',
      archivePath,
      true,
      null,
      'kit',
      created.id,
      kit.title,
      archiveSize,
    )
  }

  // -----------------------------------------------------------------------
  // Categories, services, content and settings
  // -----------------------------------------------------------------------
  await db.from('categories').insert(
    DEMO_CATEGORIES.map((category) => ({
      ...category,
      slug: category.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      is_active: true,
      created_at: nowIso,
    })),
  )

  await db.from('services').insert(
    DEMO_SERVICES.map((service) => ({
      ...service,
      is_active: true,
      created_at: nowIso,
      updated_at: nowIso,
    })),
  )

  for (const [sectionKey, content] of Object.entries(SITE_CONTENT)) {
    await db.from('site_content').insert({
      section_key: sectionKey,
      content,
      updated_at: nowIso,
    })
  }

  await db.from('site_settings').insert({
    setting_key: 'general',
    settings: SITE_SETTINGS,
    updated_at: nowIso,
  })

  // The studio photos and product artwork that ship with the app, listed in
  // the media library so the administration screens show something real.
  const studioPhotos = [
    { file: 'asap-sky-portrait.jpg', title: 'A$AP Sky portrait' },
    { file: 'mastering-workstation.jpg', title: 'Mastering workstation' },
    { file: 'mixing-console.jpg', title: 'Mixing console' },
    { file: 'vocal-chain-booth.jpg', title: 'Vocal booth' },
  ]
  for (const photo of studioPhotos) {
    const stats = await stat(path.join(PROJECT_ROOT, 'client', 'public', 'media', 'studio', photo.file)).catch(
      () => null,
    )
    registerMedia(
      photo.file,
      'studio_photo',
      `studio/${photo.file}`,
      false,
      `/media/studio/${photo.file}`,
      null,
      null,
      null,
      stats?.size ?? 0,
    )
  }

  if (mediaRows.length > 0) {
    const { error: mediaError } = await db.from('media_files').insert(mediaRows)
    if (mediaError) throw mediaError
  }

  logger.info(
    `Seeded ${DEMO_BEATS.length} beats, ${DEMO_KITS.length} sound kits, ${DEMO_SERVICES.length} services and site content`,
  )
  return true
}
