import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Play,
  Pause,
  ShoppingBag,
  CheckCircle2,
  HardDrive,
  Layers,
  Cpu,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { useCart } from '../contexts/CartContext';
import WaveformVisualizer from '../components/audio/WaveformVisualizer';
import KitCard from '../components/public/KitCard';
import { formatRwf, updatePageMeta } from '../lib/formatters';

export default function KitDetailsPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playTrack,
    seekToRatio,
    dynamicPeaks,
  } = useAudioPlayer();
  const { addKitToCart } = useCart();

  const [kit, setKit] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/public-catalog?type=kit&slug=${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Sound kit not found.');
        if (!active) return;
        setKit(data.kit);
        setRelated(data.related || []);
        updatePageMeta({
          title: data.kit.title,
          description: data.kit.short_description || data.kit.description,
          image: data.kit.artwork_url,
        });
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20">
        <div className="h-96 rounded-3xl bg-surface-app border border-subtle-app animate-pulse" />
      </div>
    );
  }

  if (error || !kit) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-bold">Sound Kit Not Found</h1>
        <p className="mt-2 text-secondary-app">{error}</p>
        <Link
          to="/kits"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-violet-600 text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Sound Library</span>
        </Link>
      </div>
    );
  }

  const uid = `kit-${kit.id}`;
  const isThisActive = currentTrack?.uid === uid;
  const isThisPlaying = isThisActive && isPlaying;
  const totalDur = isThisActive && duration > 0 ? duration : kit.demo_duration_seconds || 20;
  const progress = isThisActive && totalDur > 0 ? currentTime / totalDur : 0;
  const peaks =
    kit.demo_waveform_peaks && kit.demo_waveform_peaks.length > 0
      ? kit.demo_waveform_peaks
      : dynamicPeaks[kit.demo_audio_url] || [];

  const handlePlayDemo = () => {
    if (!kit.demo_audio_url) return;
    playTrack({
      uid,
      title: `${kit.title} (Kit Audio Demo)`,
      subtitle: `${kit.category_name} • ${kit.creator || 'A$AP Sky'}`,
      artwork_url: kit.artwork_url,
      demo_audio_url: kit.demo_audio_url,
      waveform_peaks: kit.demo_waveform_peaks,
      duration_seconds: kit.demo_duration_seconds || 20,
      detail_path: `/kits/${kit.slug}`,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <Link
        to="/kits"
        className="inline-flex items-center gap-2 text-xs font-mono-tech uppercase tracking-wider text-secondary-app hover:text-primary-app mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Sound Library</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5 space-y-6">
          <div className="aspect-square rounded-3xl overflow-hidden border border-strong-app bg-surface-app shadow-2xl">
            {kit.artwork_url ? (
              <img src={kit.artwork_url} alt={kit.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-violet-950/40" />
            )}
          </div>

          {kit.demo_audio_url && (
            <div className="p-5 rounded-2xl bg-surface-app border border-subtle-app space-y-3">
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={handlePlayDemo}
                  className="w-12 h-12 rounded-full bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shrink-0 shadow-lg"
                  aria-label="Play audio demonstration"
                >
                  {isThisPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>
                <div>
                  <div className="font-mono-tech text-[10px] uppercase text-violet-400">
                    KIT AUDIO DEMONSTRATION
                  </div>
                  <div className="text-sm font-bold">{kit.title} Preview</div>
                </div>
              </div>
              <WaveformVisualizer
                peaks={peaks}
                progress={progress}
                durationSeconds={totalDur}
                isActive={isThisActive}
                height={44}
                barCount={72}
                onSeek={(r) => {
                  if (!isThisActive) handlePlayDemo();
                  else seekToRatio(r);
                }}
              />
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 font-mono-tech text-xs text-violet-400 uppercase tracking-wider">
              <span>{kit.category_name}</span>
              <span>•</span>
              <span>VERSION {kit.version || '1.0'}</span>
            </div>
            <h1 className="font-display font-extrabold text-3xl sm:text-5xl mt-1">{kit.title}</h1>
            <div className="mt-4 font-mono-tech text-2xl sm:text-3xl font-bold text-primary-app">
              {formatRwf(kit.price_rwf)}
            </div>
          </div>

          <p className="text-sm sm:text-base text-secondary-app leading-relaxed">
            {kit.description || kit.short_description}
          </p>

          {/* Technical Specs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app">
              <Layers className="w-4 h-4 text-violet-400 mb-2" />
              <div className="font-mono-tech text-[10px] uppercase text-muted-app">Included Files</div>
              <div className="font-bold text-sm mt-0.5">{kit.sample_count || 'Multi'} Samples / Files</div>
            </div>
            <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app">
              <Cpu className="w-4 h-4 text-violet-400 mb-2" />
              <div className="font-mono-tech text-[10px] uppercase text-muted-app">Formats</div>
              <div className="font-bold text-sm mt-0.5">{kit.file_formats || '24-Bit WAV / MIDI'}</div>
            </div>
            <div className="p-4 rounded-2xl bg-surface-app border border-subtle-app">
              <HardDrive className="w-4 h-4 text-violet-400 mb-2" />
              <div className="font-mono-tech text-[10px] uppercase text-muted-app">Archive Size</div>
              <div className="font-bold text-sm mt-0.5">{kit.file_size_label || 'Studio ZIP'}</div>
            </div>
          </div>

          {kit.compatibility && (
            <div className="p-4 rounded-2xl bg-secondary-app border border-subtle-app text-xs text-secondary-app">
              <strong className="text-primary-app">DAW Compatibility:</strong> {kit.compatibility}
            </div>
          )}

          {/* Kit Contents Breakdown */}
          {Array.isArray(kit.contents_list) && kit.contents_list.length > 0 && (
            <div className="p-6 rounded-2xl bg-surface-app border border-subtle-app">
              <h2 className="font-display text-lg font-bold mb-4">Inside This Sound Kit</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {kit.contents_list.map((line, idx) => (
                  <li key={idx} className="flex items-center gap-2.5 text-sm text-secondary-app">
                    <CheckCircle2 className="w-4 h-4 text-violet-400 shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Purchase Bar */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-surface-app border border-subtle-app">
              <label htmlFor="kit-qty" className="text-xs font-mono-tech text-muted-app">
                QTY
              </label>
              <select
                id="kit-qty"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="bg-transparent text-sm font-mono-tech font-bold focus:outline-none"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n} className="bg-zinc-900 text-white">
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!kit.is_available}
              onClick={() => addKitToCart(kit, qty)}
              className="flex-1 py-4 px-6 rounded-2xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xl shadow-violet-600/25 transition"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Add to Cart — {formatRwf(kit.price_rwf * qty)}</span>
            </button>

            {kit.is_available && (
              <button
                type="button"
                onClick={() => {
                  addKitToCart(kit, qty);
                  navigate('/checkout');
                }}
                className="py-4 px-6 rounded-2xl border border-strong-app hover:border-violet-500/50 text-sm font-semibold transition"
              >
                Buy Now
              </button>
            )}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-20 pt-14 border-t border-subtle-app">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase mb-8">
            MORE SOUND KITS
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((k) => (
              <KitCard key={k.id} kit={k} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
