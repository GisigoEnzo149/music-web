import type { Beat } from '../types'

export interface Track {
  id: string
  title: string
  subtitle: string
  previewUrl: string
  coverUrl: string | null
}

/** Maps a beat to the shape the audio player needs. */
export const toTrack = (beat: Beat): Track => ({
  id: beat.id,
  title: beat.title,
  subtitle: `${beat.genre} · ${beat.bpm} BPM`,
  previewUrl: beat.previewUrl,
  coverUrl: beat.coverUrl,
})
