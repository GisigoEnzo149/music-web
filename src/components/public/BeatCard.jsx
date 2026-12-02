import { Link } from 'react-router-dom';
import { Play, Pause, ShoppingBag, ArrowUpRight, Loader2 } from 'lucide-react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import WaveformVisualizer from '../audio/WaveformVisualizer';
import { formatRwf } from '../../lib/formatters';

export default function BeatCard({ beat, layout = 'grid', onSelectLicense }) {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    playTrack,
    seekToRatio,
    dynamicPeaks,
  } = useAudioPlayer();

  const uid = `beat-${beat.id}`;
  const isThisActive = currentTrack?.uid === uid;
  const isThisPlaying = isThisActive && isPlaying;
  const isThisLoading = isThisActive && isBuffering;

  const peaks =
    beat.waveform_peaks && beat.waveform_peaks.length > 0
      ? beat.waveform_peaks
      : dynamicPeaks[beat.preview_audio_url] || [];

  const totalDur = isThisActive && duration > 0 ? duration : beat.duration_seconds || 150;
  const progress = isThisActive && totalDur > 0 ? currentTime / totalDur : 0;

  const handleTogglePlay = (e) => {
    e.preventDefault();
    e.stopPropagation();
    playTrack({
      uid,
      beat_id: beat.id,
      title: beat.title,
      subtitle: `${beat.producer_name || 'A$AP Sky'} • ${beat.bpm} BPM • ${beat.musical_key}`,
      artwork_url: beat.artwork_url,
      preview_audio_url: beat.preview_audio_url,
      waveform_peaks: beat.waveform_peaks,
      duration_seconds: beat.duration_seconds,
      detail_path: `/beats/${beat.slug}`,
    });
  };

  if (layout === 'list') {
    return (
      <div
        className={`group rounded-2xl border p-3.5 sm:p-4 transition-all duration-200 flex flex-col md:flex-row items-stretch md:items-center gap-4 ${
          isThisActive
            ? 'bg-elevated-app border-violet-500/50 shadow-xl shadow-violet-600/10'
            : 'bg-surface-app border-subtle-app hover:border-violet-500/35'
        }`}
      >
        <div className="flex items-center gap-3.5 md:w-72 shrink-0">
          <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-subtle-app">
            {beat.artwork_url ? (
              <img
                src={beat.artwork_url}
                alt={beat.title}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
              />
            ) : (
              <div className="w-full h-full bg-violet-950/50" />
            )}
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isThisPlaying ? `Pause ${beat.title}` : `Play ${beat.title}`}
              className="absolute inset-0 bg-black/45 flex items-center justify-center text-white opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition"
            >
              {isThisLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : isThisPlaying ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5 ml-0.5" />
              )}
            </button>
          </div>
          <div className="min-w-0">
            <Link
              to={`/beats/${beat.slug}`}
              className="font-display font-bold text-base text-primary-app hover:text-violet-400 truncate block"
            >
              {beat.title}
            </Link>
            <div className="flex flex-wrap items-center gap-2 mt-1 font-mono-tech text-[11px] text-muted-app">
              <span className="text-violet-400">{beat.genre}</span>
              <span>•</span>
              <span>{beat.bpm} BPM</span>
              <span>•</span>
              <span>{beat.musical_key}</span>
              <span>•</span>
              <span>{beat.duration_label}</span>
            </div>
          </div>
        </div>

        {/* Center Interactive Waveform */}
        <div className="flex-1 min-w-0 px-1">
          <WaveformVisualizer
            peaks={peaks}
            progress={progress}
            durationSeconds={totalDur}
            isActive={isThisActive}
            height={38}
            barCount={64}
            onSeek={(ratio) => {
              if (!isThisActive) {
                handleTogglePlay({ preventDefault: () => {}, stopPropagation: () => {} });
              } else {
                seekToRatio(ratio);
              }
            }}
          />
        </div>

        {/* Price & Actions */}
        <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-subtle-app">
          <div className="text-left md:text-right">
            <div className="font-mono-tech text-[10px] uppercase text-muted-app">From</div>
            <div className="font-mono-tech text-sm font-bold text-primary-app">
              {formatRwf(beat.starting_price_rwf)}
            </div>
          </div>
          <Link
            to={`/beats/${beat.slug}`}
            className="p-2.5 rounded-xl border border-subtle-app text-secondary-app hover:text-primary-app hover:border-violet-500/40"
            aria-label={`View ${beat.title} details`}
          >
            <ArrowUpRight className="w-4 h-4" />
          </Link>
          {beat.is_exclusive_sold || !beat.is_available ? (
            <span className="px-3.5 py-2 rounded-xl bg-rose-500/15 text-rose-300 font-mono-tech text-xs uppercase">
              Sold
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onSelectLicense?.(beat)}
              className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-violet-600/20 transition"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>License</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Default Curated Editorial Card Layout
  return (
    <article
      className={`group rounded-2xl border overflow-hidden flex flex-col transition-all duration-300 ${
        isThisActive
          ? 'bg-elevated-app border-violet-500/60 shadow-2xl shadow-violet-600/15 -translate-y-1'
          : 'bg-surface-app border-subtle-app hover:border-violet-500/40 hover:-translate-y-1'
      }`}
    >
      {/* Square Cover Artwork */}
      <div className="relative aspect-square overflow-hidden bg-secondary-app">
        {beat.artwork_url ? (
          <img
            src={beat.artwork_url}
            alt={beat.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition duration-700 ease-out"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-violet-950 to-zinc-950" />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-white font-mono-tech text-[11px] border border-white/15">
            {beat.genre}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-violet-300 font-mono-tech text-[11px] border border-white/15">
            {beat.bpm} BPM • {beat.musical_key}
          </span>
        </div>

        {/* Center Play Trigger */}
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={isThisPlaying ? `Pause ${beat.title}` : `Play ${beat.title}`}
          className={`absolute bottom-3.5 right-3.5 w-12 h-12 rounded-full flex items-center justify-center text-white shadow-xl transition transform group-hover:scale-105 ${
            isThisPlaying ? 'bg-violet-500 ring-4 ring-violet-500/30' : 'bg-violet-600 hover:bg-violet-500'
          }`}
        >
          {isThisLoading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : isThisPlaying ? (
            <Pause className="w-5 h-5" />
          ) : (
            <Play className="w-5 h-5 ml-0.5" />
          )}
        </button>

        <div className="absolute bottom-3.5 left-3.5 font-mono-tech text-xs text-zinc-200 bg-black/60 px-2 py-0.5 rounded">
          {beat.duration_label}
        </div>
      </div>

      {/* Content + Real Waveform */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <Link
              to={`/beats/${beat.slug}`}
              className="font-display font-bold text-lg text-primary-app hover:text-violet-400 transition line-clamp-1"
            >
              {beat.title}
            </Link>
            <Link
              to={`/beats/${beat.slug}`}
              className="text-muted-app hover:text-primary-app p-1 shrink-0"
              aria-label={`Open ${beat.title}`}
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="mt-3">
            <WaveformVisualizer
              peaks={peaks}
              progress={progress}
              durationSeconds={totalDur}
              isActive={isThisActive}
              height={34}
              barCount={52}
              onSeek={(ratio) => {
                if (!isThisActive) {
                  handleTogglePlay({ preventDefault: () => {}, stopPropagation: () => {} });
                } else {
                  seekToRatio(ratio);
                }
              }}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-subtle-app flex items-center justify-between gap-2">
          <div>
            <span className="block font-mono-tech text-[10px] uppercase tracking-wider text-muted-app">
              Starting From
            </span>
            <span className="font-mono-tech text-sm font-bold text-primary-app">
              {formatRwf(beat.starting_price_rwf)}
            </span>
          </div>

          {beat.is_exclusive_sold || !beat.is_available ? (
            <span className="px-3 py-2 rounded-xl bg-rose-500/15 text-rose-300 font-mono-tech text-xs uppercase">
              Exclusive Sold
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onSelectLicense?.(beat)}
              className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-violet-600/20 transition"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>License</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
