import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Database } from '../lib/db.js'
import { renderLoop, type LoopSpec } from '../lib/demo-audio.js'
import { logger } from '../lib/logger.js'
import { PUBLIC_PREFIX, type UploadDirs } from '../server/uploads.js'

/**
 * Sample content for a fresh install. It is only inserted into empty tables,
 * and can be skipped entirely with `npm run db:seed -- --no-demo`.
 * The audio is synthesised on the spot, so nothing is committed to the repo.
 */

interface DemoBeat {
  slug: string
  title: string
  description: string
  genre: string
  bpm: number
  musicalKey: string
  price: number
  loop: LoopSpec
}

const DEMO_BEATS: DemoBeat[] = [
  {
    slug: 'skyline-run',
    title: 'Skyline Run',
    description: 'Hard 808s, rolling hats and a late-night melody. Built for confident verses.',
    genre: 'Trap',
    bpm: 140,
    musicalKey: 'C minor',
    price: 29.99,
    loop: { bpm: 140, rootHz: 65.41, bars: 4, style: 'trap', seed: 11 },
  },
  {
    slug: 'midnight-tape',
    title: 'Midnight Tape',
    description: 'Dusty drums and a warm chord loop with room for storytelling.',
    genre: 'Boom Bap',
    bpm: 90,
    musicalKey: 'A minor',
    price: 24.99,
    loop: { bpm: 90, rootHz: 55, bars: 4, style: 'boombap', seed: 23 },
  },
  {
    slug: 'cold-summit',
    title: 'Cold Summit',
    description: 'Sliding bass and sparse, icy percussion. Dark and deliberate.',
    genre: 'Drill',
    bpm: 142,
    musicalKey: 'F minor',
    price: 34.99,
    loop: { bpm: 142, rootHz: 87.31, bars: 4, style: 'drill', seed: 37 },
  },
  {
    slug: 'after-hours',
    title: 'After Hours',
    description: 'Soft keys, slow drums and space for a melody or a topline.',
    genre: 'R&B',
    bpm: 95,
    musicalKey: 'D minor',
    price: 27.99,
    loop: { bpm: 95, rootHz: 73.42, bars: 4, style: 'rnb', seed: 41 },
  },
  {
    slug: 'golden-hour',
    title: 'Golden Hour',
    description: 'Bouncy log-drum bass and bright plucks for a feel-good record.',
    genre: 'Afrobeats',
    bpm: 105,
    musicalKey: 'G minor',
    price: 29.99,
    loop: { bpm: 105, rootHz: 98, bars: 4, style: 'afro', seed: 53 },
  },
  {
    slug: 'neon-halo',
    title: 'Neon Halo',
    description: 'A faster trap bounce with a simple, sticky synth line.',
    genre: 'Trap',
    bpm: 150,
    musicalKey: 'E minor',
    price: 39.99,
    loop: { bpm: 150, rootHz: 82.41, bars: 4, style: 'trap', seed: 67 },
  },
]

const DEMO_KITS = [
  {
    slug: 'sky-drums-vol-1',
    title: 'Sky Drums Vol. 1',
    description: 'Punchy kicks, crisp snares and tight hats, recorded and processed in the studio.',
    category: 'Drum Kit',
    price: 19.99,
    sampleCount: 180,
  },
  {
    slug: '808-and-sub-pack',
    title: '808 & Sub Pack',
    description: 'Tuned 808s and clean sub-bass one-shots that sit under any mix.',
    category: 'Bass',
    price: 24.99,
    sampleCount: 60,
  },
  {
    slug: 'analog-textures',
    title: 'Analog Textures',
    description: 'Synth loops, pads and atmospheres for building mood quickly.',
    category: 'Loops',
    price: 29.99,
    sampleCount: 120,
  },
]

const DEMO_SERVICES = [
  {
    slug: 'mixing-and-mastering',
    name: 'Mixing & Mastering',
    description: 'Your record mixed and mastered to compete with commercial releases.',
    priceFrom: 149,
    priceUnit: 'per track',
    turnaroundDays: 3,
    features: ['Full stereo mix and master', 'Two revisions included', 'WAV and MP3 delivery', 'Loudness matched to streaming targets'],
    sortOrder: 1,
  },
  {
    slug: 'custom-beat-production',
    name: 'Custom Beat Production',
    description: 'A beat built around your references, your voice and your story.',
    priceFrom: 299,
    priceUnit: 'per beat',
    turnaroundDays: 5,
    features: ['Built from your reference tracks', 'Stems and MIDI included', 'Exclusive rights available', 'Two revisions included'],
    sortOrder: 2,
  },
  {
    slug: 'vocal-recording-and-engineering',
    name: 'Vocal Recording & Engineering',
    description: 'Session recording, editing and tuning for finished vocals.',
    priceFrom: 99,
    priceUnit: 'per session',
    turnaroundDays: 1,
    features: ['Recording, editing and tuning', 'Up to three hours per session', 'Raw and processed stems'],
    sortOrder: 3,
  },
]

async function countRows(db: Database, table: string): Promise<number> {
  const { rows } = await db.query<{ count: number }>(`SELECT count(*)::int AS count FROM ${table}`)
  return rows[0].count
}

export interface SeedResult {
  beats: number
  kits: number
  services: number
}

export async function seedDemoCatalog(db: Database, dirs: UploadDirs): Promise<SeedResult> {
  const result: SeedResult = { beats: 0, kits: 0, services: 0 }

  if ((await countRows(db, 'beats')) === 0) {
    const publicDir = path.join(dirs.publicDir, 'audio')
    const privateDir = path.join(dirs.privateDir, 'beats')
    await mkdir(publicDir, { recursive: true })
    await mkdir(privateDir, { recursive: true })

    for (const beat of DEMO_BEATS) {
      const wav = renderLoop(beat.loop)
      const fileName = `demo-${beat.slug}.wav`
      await writeFile(path.join(publicDir, fileName), wav)
      await writeFile(path.join(privateDir, fileName), wav)

      await db.query(
        `INSERT INTO beats (slug, title, description, genre, bpm, musical_key, duration_seconds, price,
                            license_label, preview_url, download_path, is_featured, is_published)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Non-exclusive lease', $9, $10, true, true)`,
        [
          beat.slug,
          beat.title,
          beat.description,
          beat.genre,
          beat.bpm,
          beat.musicalKey,
          Math.round(beat.loop.bars * 4 * (60 / beat.loop.bpm)),
          beat.price,
          `${PUBLIC_PREFIX}audio/${fileName}`,
          `beats/${fileName}`,
        ],
      )
      result.beats++
    }
  }

  if ((await countRows(db, 'kits')) === 0) {
    for (const kit of DEMO_KITS) {
      await db.query(
        `INSERT INTO kits (slug, title, description, category, price, sample_count, is_featured, is_published)
         VALUES ($1, $2, $3, $4, $5, $6, true, true)`,
        [kit.slug, kit.title, kit.description, kit.category, kit.price, kit.sampleCount],
      )
      result.kits++
    }
  }

  if ((await countRows(db, 'services')) === 0) {
    for (const service of DEMO_SERVICES) {
      await db.query(
        `INSERT INTO services (slug, name, description, price_from, price_unit, turnaround_days, features, is_published, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8)`,
        [
          service.slug,
          service.name,
          service.description,
          service.priceFrom,
          service.priceUnit,
          service.turnaroundDays,
          service.features,
          service.sortOrder,
        ],
      )
      result.services++
    }
  }

  if (result.beats + result.kits + result.services > 0) {
    logger.info(`Added demo content: ${result.beats} beats, ${result.kits} kits, ${result.services} services`)
  } else {
    logger.info('Catalogue is not empty, skipped demo content')
  }
  return result
}
