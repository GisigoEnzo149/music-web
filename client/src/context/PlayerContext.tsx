import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Track } from '../lib/track'

interface PlayerContextValue {
  current: Track | null
  isPlaying: boolean
  currentTime: number
  duration: number
  volume: number
  play: (track: Track, queue?: Track[]) => void
  toggle: () => void
  seek: (seconds: number) => void
  next: () => void
  previous: () => void
  setVolume: (value: number) => void
}

const PlayerContext = createContext<PlayerContextValue | null>(null)

/** One audio element for the whole site, so two previews can never overlap. */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const queueRef = useRef<Track[]>([])
  const indexRef = useRef(0)
  const nextRef = useRef<() => void>(() => undefined)

  const [current, setCurrent] = useState<Track | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolumeState] = useState(0.8)

  const start = useCallback((track: Track) => {
    const audio = audioRef.current
    if (!audio) return
    setCurrent(track)
    setCurrentTime(0)
    setDuration(0)
    audio.src = track.previewUrl
    void audio.play().catch(() => setIsPlaying(false))
  }, [])

  const next = useCallback(() => {
    const list = queueRef.current
    const nextIndex = indexRef.current + 1
    if (nextIndex >= list.length) {
      audioRef.current?.pause()
      return
    }
    indexRef.current = nextIndex
    start(list[nextIndex])
  }, [start])

  const previous = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.currentTime > 3 || indexRef.current === 0) {
      audio.currentTime = 0
      return
    }
    indexRef.current -= 1
    start(queueRef.current[indexRef.current])
  }, [start])

  useEffect(() => {
    nextRef.current = next
  }, [next])

  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'metadata'
    audio.volume = 0.8
    audioRef.current = audio

    const onTime = () => setCurrentTime(audio.currentTime)
    const onMetadata = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
    const onPlay = () => setIsPlaying(true)
    const onPause = () => setIsPlaying(false)
    const onEnded = () => nextRef.current()

    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('loadedmetadata', onMetadata)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded)

    return () => {
      audio.pause()
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('loadedmetadata', onMetadata)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
      audioRef.current = null
    }
  }, [])

  const play = useCallback(
    (track: Track, queue?: Track[]) => {
      if (queue && queue.length > 0) {
        queueRef.current = queue
        const found = queue.findIndex((item) => item.id === track.id)
        indexRef.current = found >= 0 ? found : 0
      }
      start(track)
    },
    [start],
  )

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio || !current) return
    if (audio.paused) void audio.play().catch(() => setIsPlaying(false))
    else audio.pause()
  }, [current])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = seconds
    setCurrentTime(seconds)
  }, [])

  const setVolume = useCallback((value: number) => {
    const clamped = Math.min(1, Math.max(0, value))
    setVolumeState(clamped)
    if (audioRef.current) audioRef.current.volume = clamped
  }, [])

  const value = useMemo<PlayerContextValue>(
    () => ({ current, isPlaying, currentTime, duration, volume, play, toggle, seek, next, previous, setVolume }),
    [current, isPlaying, currentTime, duration, volume, play, toggle, seek, next, previous, setVolume],
  )

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext)
  if (!context) throw new Error('usePlayer must be used inside PlayerProvider')
  return context
}
