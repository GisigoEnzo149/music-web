import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { extractWaveformFromUrl } from '../lib/audioWaveform';

const AudioPlayerContext = createContext(null);

const REACTIVE_STORAGE_KEY = 'asap_sky_audio_reactive';

export function AudioPlayerProvider({ children }) {
  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const freqBufferRef = useRef(null);

  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [audioError, setAudioError] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [dynamicPeaks, setDynamicPeaks] = useState({});

  const [audioReactiveEnabled, setAudioReactiveEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(REACTIVE_STORAGE_KEY);
      if (saved === 'false') return false;
    } catch {
      // ignore
    }
    return true;
  });

  // Initialize single shared HTML5 Audio element (never autoplays!)
  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'metadata';
    audio.volume = 0.85;
    audioRef.current = audio;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onLoadedMetadata = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
      setIsBuffering(false);
    };
    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => {
      setIsPlaying(true);
      setIsBuffering(false);
      setAudioError(null);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onError = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      setAudioError('Preview stream unavailable or interrupted.');
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, []);

  const ensureWebAudioAnalyser = useCallback(() => {
    if (!audioRef.current || analyserRef.current) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
      const source = ctx.createMediaElementSource(audioRef.current);
      source.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceNodeRef.current = source;
      freqBufferRef.current = new Uint8Array(analyser.frequencyBinCount);
    } catch (err) {
      // Fallback gracefully if browser blocks MediaElementSource CORS
      console.warn('Web Audio analyser fallback:', err.message);
    }
  }, []);

  const pauseAllSoundCloudEmbeds = useCallback(() => {
    try {
      const iframes = document.querySelectorAll('iframe[data-soundcloud-embed="true"]');
      iframes.forEach((frame) => {
        frame.contentWindow?.postMessage(JSON.stringify({ method: 'pause' }), '*');
      });
    } catch {
      // ignore cross-frame errors
    }
  }, []);

  const playTrack = useCallback(
    async (track) => {
      if (!track || !audioRef.current) return;
      const previewUrl = track.preview_audio_url || track.demo_audio_url;
      if (!previewUrl) {
        setAudioError('No native audio preview attached to this item.');
        return;
      }

      pauseAllSoundCloudEmbeds();
      ensureWebAudioAnalyser();

      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }

      const audio = audioRef.current;
      const isSameTrack = currentTrack?.uid === track.uid;

      if (isSameTrack) {
        if (audio.paused) {
          setIsBuffering(true);
          try {
            await audio.play();
          } catch (err) {
            setIsBuffering(false);
            setAudioError(err.message || 'Playback prevented.');
          }
        } else {
          audio.pause();
        }
        return;
      }

      // Stop previous preview immediately
      audio.pause();
      setAudioError(null);
      setIsBuffering(true);
      setCurrentTime(0);
      setDuration(track.duration_seconds || 0);
      setCurrentTrack(track);
      setIsMinimized(false);

      audio.src = previewUrl;
      audio.load();

      try {
        await audio.play();
        if (track.beat_id) {
          fetch('/api/public-catalog', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'record_play', beat_id: track.beat_id }),
          }).catch(() => {});
        }
      } catch (err) {
        setIsBuffering(false);
        setAudioError('Unable to play audio stream.');
        console.warn('Audio play error:', err);
      }

      // If track does not yet have cached waveform peaks, decode actual audio stream in background
      if ((!track.waveform_peaks || track.waveform_peaks.length === 0) && !dynamicPeaks[previewUrl]) {
        extractWaveformFromUrl(previewUrl, 96)
          .then((decoded) => {
            if (decoded?.peaks) {
              setDynamicPeaks((prev) => ({ ...prev, [previewUrl]: decoded.peaks }));
            }
          })
          .catch(() => {});
      }
    },
    [currentTrack, dynamicPeaks, ensureWebAudioAnalyser, pauseAllSoundCloudEmbeds]
  );

  const pausePlayback = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, []);

  const closePlayer = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setCurrentTrack(null);
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  const seekToRatio = useCallback(
    (ratio) => {
      const audio = audioRef.current;
      if (!audio) return;
      const clamped = Math.max(0, Math.min(1, ratio));
      const targetDuration =
        audio.duration && Number.isFinite(audio.duration) ? audio.duration : duration;
      if (targetDuration > 0) {
        audio.currentTime = clamped * targetDuration;
        setCurrentTime(audio.currentTime);
      }
    },
    [duration]
  );

  const setVolume = useCallback((val) => {
    const clamped = Math.max(0, Math.min(1, Number(val)));
    setVolumeState(clamped);
    setIsMuted(clamped === 0);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped === 0;
    }
  }, []);

  const toggleMute = useCallback(() => {
    if (!audioRef.current) return;
    const next = !isMuted;
    setIsMuted(next);
    audioRef.current.muted = next;
  }, [isMuted]);

  const toggleAudioReactive = useCallback(() => {
    setAudioReactiveEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(REACTIVE_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Real-time Web Audio FFT analyzer metrics for 3D visual environment (zero fake random data!)
  const getFrequencyMetrics = useCallback(() => {
    if (!audioReactiveEnabled || !isPlaying || !analyserRef.current || !freqBufferRef.current) {
      return { active: false, bass: 0, mid: 0, high: 0, overall: 0, bins: null };
    }
    const analyser = analyserRef.current;
    const buf = freqBufferRef.current;
    analyser.getByteFrequencyData(buf);

    let bassSum = 0;
    for (let i = 0; i < 10; i++) bassSum += buf[i];
    let midSum = 0;
    for (let i = 10; i < 48; i++) midSum += buf[i];
    let highSum = 0;
    for (let i = 48; i < 96; i++) highSum += buf[i];

    const bass = bassSum / (10 * 255);
    const mid = midSum / (38 * 255);
    const high = highSum / (48 * 255);
    const overall = bass * 0.5 + mid * 0.35 + high * 0.15;

    return { active: true, bass, mid, high, overall, bins: buf };
  }, [audioReactiveEnabled, isPlaying]);

  return (
    <AudioPlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        isBuffering,
        audioError,
        currentTime,
        duration,
        volume,
        isMuted,
        isMinimized,
        setIsMinimized,
        audioReactiveEnabled,
        toggleAudioReactive,
        playTrack,
        pausePlayback,
        closePlayer,
        seekToRatio,
        setVolume,
        toggleMute,
        getFrequencyMetrics,
        dynamicPeaks,
      }}
    >
      {children}
    </AudioPlayerContext.Provider>
  );
}

export const useAudioPlayer = () => useContext(AudioPlayerContext);
