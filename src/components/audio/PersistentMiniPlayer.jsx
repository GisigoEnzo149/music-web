import { Link } from 'react-router-dom';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  X,
  Activity,
  Loader2,
} from 'lucide-react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import WaveformVisualizer from './WaveformVisualizer';
import { formatDuration } from '../../lib/formatters';

export default function PersistentMiniPlayer() {
  const {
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
    closePlayer,
    seekToRatio,
    setVolume,
    toggleMute,
    dynamicPeaks,
  } = useAudioPlayer();

  if (!currentTrack) return null;

  const previewUrl = currentTrack.preview_audio_url || currentTrack.demo_audio_url;
  const resolvedPeaks =
    currentTrack.waveform_peaks && currentTrack.waveform_peaks.length > 0
      ? currentTrack.waveform_peaks
      : dynamicPeaks[previewUrl] || [];

  const totalDur = duration || currentTrack.duration_seconds || 1;
  const progress = totalDur > 0 ? currentTime / totalDur : 0;

  if (isMinimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50 glass-panel rounded-full pl-2 pr-3 py-1.5 shadow-2xl flex items-center gap-2.5 border border-strong-app">
        <button
          type="button"
          onClick={() => playTrack(currentTrack)}
          className="w-9 h-9 rounded-full bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center transition"
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isBuffering ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 ml-0.5" />
          )}
        </button>
        <div className="max-w-[140px] truncate">
          <div className="text-xs font-semibold text-primary-app truncate">{currentTrack.title}</div>
          <div className="font-mono-tech text-[10px] text-muted-app">
            {formatDuration(currentTime)} / {formatDuration(totalDur)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="p-1.5 text-secondary-app hover:text-primary-app"
          aria-label="Expand player"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={closePlayer}
          className="p-1.5 text-secondary-app hover:text-rose-400"
          aria-label="Close player"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-0 inset-x-0 z-50 glass-panel border-t border-strong-app shadow-2xl">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center gap-3 sm:gap-5">
        {/* Artwork + Track Metadata */}
        <div className="flex items-center gap-3 min-w-0 w-44 sm:w-60 shrink-0">
          {currentTrack.artwork_url ? (
            <img
              src={currentTrack.artwork_url}
              alt={currentTrack.title}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg object-cover border border-subtle-app shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-lg bg-violet-950/60 border border-subtle-app shrink-0" />
          )}
          <div className="min-w-0">
            {currentTrack.detail_path ? (
              <Link
                to={currentTrack.detail_path}
                className="block text-sm font-bold text-primary-app hover:text-violet-400 truncate"
              >
                {currentTrack.title}
              </Link>
            ) : (
              <div className="text-sm font-bold text-primary-app truncate">{currentTrack.title}</div>
            )}
            <div className="text-xs text-secondary-app truncate">
              {currentTrack.subtitle || 'A$AP Sky'}
            </div>
            {audioError && <div className="text-[11px] text-rose-400 truncate">{audioError}</div>}
          </div>
        </div>

        {/* Play/Pause Control */}
        <button
          type="button"
          onClick={() => playTrack(currentTrack)}
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-violet-600/30 transition transform active:scale-95"
          aria-label={isPlaying ? 'Pause track' : 'Play track'}
        >
          {isBuffering ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-5 h-5" />
          ) : (
            <Play className="w-5 h-5 ml-0.5" />
          )}
        </button>

        {/* Genuine Interactive Waveform + Timestamps */}
        <div className="flex-1 flex items-center gap-3 min-w-0">
          <span className="hidden sm:inline-block font-mono-tech text-xs text-secondary-app w-10 text-right">
            {formatDuration(currentTime)}
          </span>
          <div className="flex-1 min-w-0">
            <WaveformVisualizer
              peaks={resolvedPeaks}
              progress={progress}
              durationSeconds={totalDur}
              isActive={true}
              height={34}
              barCount={68}
              onSeek={(ratio) => seekToRatio(ratio)}
            />
          </div>
          <span className="hidden sm:inline-block font-mono-tech text-xs text-muted-app w-10">
            {formatDuration(totalDur)}
          </span>
        </div>

        {/* Audio-Reactive Toggle + Volume + Minimize/Close */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleAudioReactive}
            title={
              audioReactiveEnabled
                ? 'Audio-reactive visuals ON (click to disable)'
                : 'Audio-reactive visuals OFF (click to enable)'
            }
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono-tech border transition ${
              audioReactiveEnabled
                ? 'border-violet-500/50 bg-violet-500/15 text-violet-300'
                : 'border-subtle-app text-muted-app hover:text-primary-app'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>FX</span>
          </button>

          <div className="hidden lg:flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className="p-1.5 text-secondary-app hover:text-primary-app"
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              aria-label="Playback volume"
              className="w-20 accent-violet-500 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            className="p-1.5 text-secondary-app hover:text-primary-app"
            aria-label="Minimize player"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={closePlayer}
            className="p-1.5 text-secondary-app hover:text-rose-400"
            aria-label="Close player"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
