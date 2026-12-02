/**
 * Synthesises short instrumental loops as WAV files for the demo catalogue.
 *
 * The repository ships no audio at all: `npm run db:seed` writes these files
 * into the uploads folder, so the sample beats are playable on any machine
 * without downloading anything.
 */

export type LoopStyle = 'trap' | 'drill' | 'boombap' | 'rnb' | 'afro'

export interface LoopSpec {
  bpm: number
  /** Root note of the bass, in Hz. */
  rootHz: number
  bars: number
  style: LoopStyle
  /** Seed for the noise generator, so a given beat always sounds the same. */
  seed: number
}

const SAMPLE_RATE = 32_000

interface Pattern {
  /** One value per 16th note. 0 means silent, otherwise the hit strength. */
  kick: number[]
  snare: number[]
  hat: number[]
  /** Semitones above the root, or null for a rest. */
  bass: (number | null)[]
  melody: (number | null)[]
  /** Chord, in semitones above the root, sustained for the whole bar. */
  pad?: number[]
}

const PATTERNS: Record<LoopStyle, Pattern> = {
  trap: {
    kick: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat: [1, 0, 0.6, 0, 1, 0, 0.6, 0.5, 1, 0, 0.6, 0, 1, 0, 0.6, 0.7],
    bass: [0, null, null, null, null, null, 0, null, null, null, 3, null, null, null, null, null],
    melody: [12, null, null, 10, null, null, 7, null, null, 5, null, 7, null, null, 10, null],
  },
  drill: {
    kick: [1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat: [0.8, 0, 0.5, 0.8, 0, 0.5, 0.8, 0, 0.5, 0.8, 0, 0.5, 0.8, 0, 0.6, 0.6],
    bass: [0, null, null, 0, null, null, null, null, null, null, 5, null, null, null, null, null],
    melody: [null, null, 12, null, null, 10, null, null, 7, null, null, 5, null, null, 3, null],
  },
  boombap: {
    kick: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.35],
    hat: [0.9, 0, 0.6, 0, 0.9, 0, 0.6, 0, 0.9, 0, 0.6, 0, 0.9, 0, 0.6, 0.4],
    bass: [0, null, null, null, null, null, null, 0, null, null, 0, null, null, 7, null, null],
    melody: [7, null, null, 10, null, null, 12, null, null, 10, null, 7, null, 5, null, null],
    pad: [0, 3, 7, 10],
  },
  rnb: {
    kick: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0],
    hat: [0.5, 0.3, 0.5, 0.3, 0.5, 0.3, 0.5, 0.3, 0.5, 0.3, 0.5, 0.3, 0.5, 0.3, 0.5, 0.4],
    bass: [0, null, null, null, null, null, 0, null, null, null, 0, null, null, null, 5, null],
    melody: [12, null, 10, null, 7, null, null, 10, null, 12, null, null, 15, null, 12, null],
    pad: [0, 3, 7, 10],
  },
  afro: {
    kick: [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0],
    hat: [0.6, 0.3, 0.6, 0.3, 0.6, 0.3, 0.6, 0.3, 0.6, 0.3, 0.6, 0.3, 0.6, 0.3, 0.6, 0.3],
    bass: [0, null, null, 0, null, null, 0, null, 0, null, null, 0, null, null, 7, null],
    melody: [12, null, 7, null, 10, null, 7, null, 12, null, 15, null, 12, null, 10, null],
  },
}

/** Small deterministic random number generator (mulberry32). */
function createRandom(seed: number): () => number {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Mix = Float32Array

function addKick(mix: Mix, start: number, gain: number): void {
  const length = Math.min(mix.length - start, Math.floor(0.4 * SAMPLE_RATE))
  let phase = 0
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE
    phase += (2 * Math.PI * (48 + 120 * Math.exp(-t * 30))) / SAMPLE_RATE
    mix[start + i] += Math.sin(phase) * Math.exp(-t * 8) * gain
  }
}

function addSnare(mix: Mix, start: number, gain: number, random: () => number): void {
  const length = Math.min(mix.length - start, Math.floor(0.25 * SAMPLE_RATE))
  let phase = 0
  let previous = 0
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE
    phase += (2 * Math.PI * 190) / SAMPLE_RATE
    const tone = Math.sin(phase) * Math.exp(-t * 24) * 0.45
    const white = random() * 2 - 1
    const bright = white - previous * 0.85
    previous = white
    mix[start + i] += (tone + bright * Math.exp(-t * 18) * 0.55) * gain
  }
}

function addHat(mix: Mix, start: number, gain: number, random: () => number): void {
  const length = Math.min(mix.length - start, Math.floor(0.06 * SAMPLE_RATE))
  let previous = 0
  for (let i = 0; i < length; i++) {
    const white = random() * 2 - 1
    const bright = white - previous
    previous = white
    mix[start + i] += bright * Math.exp(-(i / SAMPLE_RATE) * 90) * gain
  }
}

function addBass(mix: Mix, start: number, frequency: number, seconds: number, gain: number): void {
  const length = Math.min(mix.length - start, Math.floor(seconds * SAMPLE_RATE))
  let phase = 0
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE
    phase += (2 * Math.PI * frequency * (1 + 0.35 * Math.exp(-t * 40))) / SAMPLE_RATE
    const attack = Math.min(1, t / 0.004)
    const release = Math.max(0, Math.min(1, (seconds - t) / 0.02))
    mix[start + i] += Math.tanh(Math.sin(phase) * 1.6) * attack * release * Math.exp(-t * 2.2) * gain
  }
}

function addPluck(mix: Mix, start: number, frequency: number, seconds: number, gain: number): void {
  const length = Math.min(mix.length - start, Math.floor(seconds * SAMPLE_RATE))
  let phase = 0
  let low = 0
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE
    phase += frequency / SAMPLE_RATE
    const position = phase - Math.floor(phase)
    const raw = (2 * position - 1) * 0.7 + (position < 0.5 ? 0.15 : -0.15)
    // A one-pole low-pass whose cutoff falls over time: bright attack, soft tail.
    low += (0.06 + 0.45 * Math.exp(-t * 12)) * (raw - low)
    const release = Math.max(0, Math.min(1, (seconds - t) / 0.03))
    mix[start + i] += low * Math.min(1, t / 0.003) * release * Math.exp(-t * 5) * gain
  }
}

function addPad(mix: Mix, start: number, frequencies: number[], seconds: number, gain: number): void {
  const length = Math.min(mix.length - start, Math.floor(seconds * SAMPLE_RATE))
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE
    let sample = 0
    for (const frequency of frequencies) {
      sample += Math.sin(2 * Math.PI * frequency * t) + 0.3 * Math.sin(2 * Math.PI * frequency * 2.003 * t)
    }
    const envelope = Math.min(1, t / 0.25) * Math.max(0, Math.min(1, (seconds - t) / 0.25))
    mix[start + i] += (sample / frequencies.length) * envelope * gain
  }
}

function encodeWav(mix: Mix): Buffer {
  let peak = 0
  for (const sample of mix) peak = Math.max(peak, Math.abs(sample))
  const scale = peak > 0 ? 0.9 / peak : 1

  // Fade the last 30 ms so the loop does not end on a click.
  const fadeLength = Math.min(mix.length, Math.floor(0.03 * SAMPLE_RATE))

  const dataBytes = mix.length * 2
  const buffer = Buffer.alloc(44 + dataBytes)
  buffer.write('RIFF', 0, 'ascii')
  buffer.writeUInt32LE(36 + dataBytes, 4)
  buffer.write('WAVE', 8, 'ascii')
  buffer.write('fmt ', 12, 'ascii')
  buffer.writeUInt32LE(16, 16) // header size
  buffer.writeUInt16LE(1, 20) // PCM
  buffer.writeUInt16LE(1, 22) // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24)
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28) // bytes per second
  buffer.writeUInt16LE(2, 32) // block alignment
  buffer.writeUInt16LE(16, 34) // bits per sample
  buffer.write('data', 36, 'ascii')
  buffer.writeUInt32LE(dataBytes, 40)

  for (let i = 0; i < mix.length; i++) {
    const fade = i >= mix.length - fadeLength ? (mix.length - i) / fadeLength : 1
    const sample = Math.max(-1, Math.min(1, mix[i] * scale * fade))
    buffer.writeInt16LE(Math.round(sample * 32_767), 44 + i * 2)
  }
  return buffer
}

/** Renders one loop and returns it as a 16-bit mono WAV file. */
export function renderLoop(spec: LoopSpec): Buffer {
  const pattern = PATTERNS[spec.style]
  const random = createRandom(spec.seed)
  const stepSeconds = 60 / spec.bpm / 4
  const totalSteps = spec.bars * 16
  const mix = new Float32Array(Math.ceil(totalSteps * stepSeconds * SAMPLE_RATE))

  const semitones = (offset: number) => 2 ** (offset / 12)

  for (let bar = 0; bar < spec.bars; bar++) {
    for (let step = 0; step < 16; step++) {
      const start = Math.floor((bar * 16 + step) * stepSeconds * SAMPLE_RATE)
      if (pattern.kick[step]) addKick(mix, start, 0.9)
      if (pattern.snare[step]) addSnare(mix, start, pattern.snare[step] * 0.7, random)
      if (pattern.hat[step]) addHat(mix, start, pattern.hat[step] * 0.35, random)

      const bassNote = pattern.bass[step]
      if (bassNote !== null) {
        addBass(mix, start, spec.rootHz * semitones(bassNote), stepSeconds * 3, 0.75)
      }

      const melodyNote = pattern.melody[step]
      if (melodyNote !== null) {
        addPluck(mix, start, spec.rootHz * 4 * semitones(melodyNote), stepSeconds * 2.5, 0.3)
      }
    }

    if (pattern.pad) {
      const start = Math.floor(bar * 16 * stepSeconds * SAMPLE_RATE)
      addPad(mix, start, pattern.pad.map((note) => spec.rootHz * 2 * semitones(note)), 16 * stepSeconds, 0.12)
    }
  }

  return encodeWav(mix)
}
