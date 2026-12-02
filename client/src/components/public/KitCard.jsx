import { Link } from 'react-router-dom';
import { Play, Pause, ShoppingBag, ArrowUpRight } from 'lucide-react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import { useCart } from '../../contexts/CartContext';
import { formatRwf } from '../../lib/formatters';

export default function KitCard({ kit }) {
  const { currentTrack, isPlaying, playTrack } = useAudioPlayer();
  const { addKitToCart } = useCart();

  const uid = `kit-${kit.id}`;
  const isPlayingDemo = currentTrack?.uid === uid && isPlaying;

  const handleDemoPlay = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!kit.demo_audio_url) return;
    playTrack({
      uid,
      title: `${kit.title} (Kit Demo)`,
      subtitle: `${kit.category_name} • ${kit.creator || 'A$AP Sky'}`,
      artwork_url: kit.artwork_url,
      demo_audio_url: kit.demo_audio_url,
      waveform_peaks: kit.demo_waveform_peaks,
      duration_seconds: kit.demo_duration_seconds || 20,
      detail_path: `/kits/${kit.slug}`,
    });
  };

  return (
    <article className="group rounded-2xl bg-surface-app border border-subtle-app hover:border-violet-500/40 overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1">
      <div className="relative aspect-square overflow-hidden bg-secondary-app">
        {kit.artwork_url ? (
          <img
            src={kit.artwork_url}
            alt={kit.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition duration-700 ease-out"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-tr from-zinc-900 to-violet-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />

        <div className="absolute top-3 left-3">
          <span className="px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md text-violet-300 font-mono-tech text-[11px] border border-white/15">
            {kit.category_name}
          </span>
        </div>

        {kit.demo_audio_url && (
          <button
            type="button"
            onClick={handleDemoPlay}
            aria-label={isPlayingDemo ? `Pause ${kit.title} demo` : `Play ${kit.title} demo`}
            className="absolute bottom-3 right-3 w-11 h-11 rounded-full bg-black/80 hover:bg-violet-600 text-white border border-white/20 flex items-center justify-center transition"
          >
            {isPlayingDemo ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
        )}

        {kit.sample_count > 0 && (
          <div className="absolute bottom-3 left-3 font-mono-tech text-[11px] text-zinc-200 bg-black/65 px-2.5 py-0.5 rounded">
            {kit.sample_count} FILES
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <Link
              to={`/kits/${kit.slug}`}
              className="font-display font-bold text-lg text-primary-app hover:text-violet-400 transition line-clamp-1"
            >
              {kit.title}
            </Link>
            <Link
              to={`/kits/${kit.slug}`}
              className="text-muted-app hover:text-primary-app p-1 shrink-0"
              aria-label={`View ${kit.title} details`}
            >
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="text-xs text-muted-app mt-0.5">By {kit.creator || 'A$AP Sky'}</div>
          {kit.short_description && (
            <p className="mt-2 text-xs text-secondary-app line-clamp-2 leading-relaxed">
              {kit.short_description}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-subtle-app flex items-center justify-between gap-2">
          <div className="font-mono-tech text-sm font-bold text-primary-app">
            {formatRwf(kit.price_rwf)}
          </div>
          {kit.is_available ? (
            <button
              type="button"
              onClick={() => addKitToCart(kit, 1)}
              className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-violet-600/20 transition"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Add to Cart</span>
            </button>
          ) : (
            <span className="text-xs font-mono-tech text-muted-app uppercase">Unavailable</span>
          )}
        </div>
      </div>
    </article>
  );
}
