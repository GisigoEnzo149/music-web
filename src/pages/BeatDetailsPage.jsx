import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Play,
  Pause,
  ShoppingBag,
  ArrowLeft,
  Check,
  ShieldCheck,
  FileText,
  Loader2,
} from 'lucide-react';
import { useAudioPlayer } from '../contexts/AudioPlayerContext';
import { useCart } from '../contexts/CartContext';
import WaveformVisualizer from '../components/audio/WaveformVisualizer';
import SoundCloudEmbed from '../components/audio/SoundCloudEmbed';
import BeatCard from '../components/public/BeatCard';
import LicensePickerModal from '../components/public/LicensePickerModal';
import { formatDuration, formatRwf, updatePageMeta } from '../lib/formatters';

export default function BeatDetailsPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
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
  const { addBeatToCart } = useCart();

  const [beat, setBeat] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedLicenseId, setSelectedLicenseId] = useState(null);
  const [expandedTerms, setExpandedTerms] = useState(false);
  const [relatedModalBeat, setRelatedModalBeat] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/public-catalog?type=beat&slug=${encodeURIComponent(slug)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Beat not found.');
        if (!active) return;
        setBeat(data.beat);
        setRelated(data.related || []);
        const avail = (data.beat?.licenses || []).find((l) => !l.is_sold) || data.beat?.licenses?.[0];
        setSelectedLicenseId(avail?.id || null);
        updatePageMeta({
          title: data.beat.title,
          description: `${data.beat.title} — ${data.beat.genre} instrumental (${data.beat.bpm} BPM, ${data.beat.musical_key}) produced by A$AP Sky.`,
          image: data.beat.artwork_url,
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="h-96 rounded-3xl bg-surface-app border border-subtle-app animate-pulse" />
      </div>
    );
  }

  if (error || !beat) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-bold">Instrumental Not Found</h1>
        <p className="mt-2 text-secondary-app">{error || 'This beat may have been unpublished.'}</p>
        <Link
          to="/beats"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-violet-600 text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Beat Marketplace</span>
        </Link>
      </div>
    );
  }

  const uid = `beat-${beat.id}`;
  const isThisActive = currentTrack?.uid === uid;
  const isThisPlaying = isThisActive && isPlaying;
  const isThisLoading = isThisActive && isBuffering;
  const totalDur = isThisActive && duration > 0 ? duration : beat.duration_seconds || 150;
  const progress = isThisActive && totalDur > 0 ? currentTime / totalDur : 0;

  const peaks =
    beat.waveform_peaks && beat.waveform_peaks.length > 0
      ? beat.waveform_peaks
      : dynamicPeaks[beat.preview_audio_url] || [];

  const handlePlay = () => {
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

  const selectedLicense =
    (beat.licenses || []).find((l) => l.id === selectedLicenseId) || beat.licenses?.[0];

  const renderNativePlayer = () => (
    <div className="p-5 rounded-2xl bg-secondary-app border border-subtle-app space-y-4">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={handlePlay}
          className="w-14 h-14 rounded-full bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shrink-0 shadow-xl shadow-violet-600/30 transition"
          aria-label={isThisPlaying ? 'Pause preview' : 'Play preview'}
        >
          {isThisLoading ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : isThisPlaying ? (
            <Pause className="w-6 h-6" />
          ) : (
            <Play className="w-6 h-6 ml-0.5" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="font-mono-tech text-[11px] text-violet-400 uppercase tracking-wider">
            A$AP SKY NATIVE STUDIO PLAYER
          </div>
          <div className="font-bold text-base truncate">{beat.title}</div>
          <div className="font-mono-tech text-xs text-muted-app mt-0.5">
            {isThisActive ? formatDuration(currentTime) : '0:00'} / {formatDuration(totalDur)}
          </div>
        </div>
      </div>

      <WaveformVisualizer
        peaks={peaks}
        progress={progress}
        durationSeconds={totalDur}
        isActive={isThisActive}
        height={56}
        barCount={88}
        onSeek={(ratio) => {
          if (!isThisActive) handlePlay();
          else seekToRatio(ratio);
        }}
      />
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <Link
        to="/beats"
        className="inline-flex items-center gap-2 text-xs font-mono-tech uppercase tracking-wider text-secondary-app hover:text-primary-app mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Beats</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Artwork + Audio Player + Beat Metadata */}
        <div className="lg:col-span-5 space-y-6">
          <div className="aspect-square rounded-3xl overflow-hidden border border-strong-app bg-surface-app shadow-2xl">
            {beat.artwork_url ? (
              <img src={beat.artwork_url} alt={beat.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-violet-950/40" />
            )}
          </div>

          {beat.audio_source === 'soundcloud' && beat.soundcloud_embed_enabled && beat.soundcloud_url ? (
            <SoundCloudEmbed
              url={beat.soundcloud_url}
              displayMode={beat.soundcloud_display_mode}
              fallbackRender={renderNativePlayer}
            />
          ) : (
            renderNativePlayer()
          )}

          {/* Technical Specifications */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-surface-app border border-subtle-app">
              <div className="font-mono-tech text-[10px] text-muted-app uppercase">BPM</div>
              <div className="font-mono-tech text-base font-bold mt-0.5">{beat.bpm}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-surface-app border border-subtle-app">
              <div className="font-mono-tech text-[10px] text-muted-app uppercase">KEY</div>
              <div className="font-mono-tech text-base font-bold mt-0.5">{beat.musical_key}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-surface-app border border-subtle-app">
              <div className="font-mono-tech text-[10px] text-muted-app uppercase">GENRE</div>
              <div className="font-mono-tech text-sm font-bold mt-0.5 truncate">{beat.genre}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-surface-app border border-subtle-app">
              <div className="font-mono-tech text-[10px] text-muted-app uppercase">LENGTH</div>
              <div className="font-mono-tech text-base font-bold mt-0.5">{beat.duration_label}</div>
            </div>
          </div>

          {beat.description && (
            <div className="p-5 rounded-2xl bg-surface-app border border-subtle-app">
              <h2 className="font-mono-tech text-xs uppercase tracking-wider text-muted-app mb-2">
                Producer Notes
              </h2>
              <p className="text-sm text-secondary-app leading-relaxed">{beat.description}</p>
              {Array.isArray(beat.tags) && beat.tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {beat.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-full bg-secondary-app border border-subtle-app font-mono-tech text-[11px] text-muted-app"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Licensing Configuration & Purchase */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className="font-mono-tech text-xs text-violet-400 uppercase tracking-widest">
              PRODUCED BY {beat.producer_name || 'A$AP SKY'}
            </div>
            <h1 className="font-display font-extrabold text-3xl sm:text-5xl mt-1">{beat.title}</h1>
          </div>

          <div className="p-6 sm:p-7 rounded-3xl bg-surface-app border border-strong-app space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Select a License Tier</h2>
              <span className="font-mono-tech text-xs text-muted-app">CURRENCY: RWF</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {(beat.licenses || []).map((lic) => {
                const isSelected = selectedLicense?.id === lic.id;
                const soldOut = lic.is_sold || beat.is_exclusive_sold;
                return (
                  <button
                    key={lic.id}
                    type="button"
                    disabled={soldOut}
                    onClick={() => setSelectedLicenseId(lic.id)}
                    className={`p-4 rounded-2xl border text-left transition ${
                      soldOut
                        ? 'opacity-45 cursor-not-allowed border-subtle-app bg-secondary-app'
                        : isSelected
                          ? 'border-violet-500 bg-violet-500/12 shadow-lg shadow-violet-600/10'
                          : 'border-subtle-app bg-secondary-app hover:border-violet-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-elevated-app text-violet-400">
                        {lic.tier_type}
                      </span>
                      {soldOut ? (
                        <span className="font-mono-tech text-[10px] uppercase text-rose-400">Sold</span>
                      ) : (
                        isSelected && (
                          <span className="w-5 h-5 rounded-full bg-violet-600 text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )
                      )}
                    </div>
                    <div className="font-bold text-base mt-2">{lic.name}</div>
                    <div className="font-mono-tech text-lg font-bold text-primary-app mt-2">
                      {formatRwf(lic.price_rwf)}
                    </div>
                    <div className="text-xs text-muted-app mt-1">{lic.delivery_formats}</div>
                  </button>
                );
              })}
            </div>

            {selectedLicense && (
              <div className="p-5 rounded-2xl bg-secondary-app border border-subtle-app space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <ShieldCheck className="w-4 h-4 text-violet-400" />
                  <span>Included License Permissions — {selectedLicense.name}</span>
                </div>
                {selectedLicense.description && (
                  <p className="text-xs text-secondary-app leading-relaxed">
                    {selectedLicense.description}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-surface-app border border-subtle-app">
                    <span className="font-mono-tech text-[10px] uppercase text-muted-app block">
                      Delivered Formats
                    </span>
                    <span className="font-semibold mt-0.5 block">
                      {selectedLicense.delivery_formats}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-app border border-subtle-app">
                    <span className="font-mono-tech text-[10px] uppercase text-muted-app block">
                      Streaming Limit
                    </span>
                    <span className="font-semibold mt-0.5 block">
                      {selectedLicense.streaming_limit || 'Unlimited'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-app border border-subtle-app">
                    <span className="font-mono-tech text-[10px] uppercase text-muted-app block">
                      Distribution Limit
                    </span>
                    <span className="font-semibold mt-0.5 block">
                      {selectedLicense.distribution_limit || 'Commercial Distribution'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-app border border-subtle-app">
                    <span className="font-mono-tech text-[10px] uppercase text-muted-app block">
                      Credit Requirement
                    </span>
                    <span className="font-semibold mt-0.5 block">
                      {selectedLicense.credit_requirement || 'Prod. by A$AP Sky'}
                    </span>
                  </div>
                </div>

                {selectedLicense.full_terms && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedTerms((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-400 hover:text-violet-300"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{expandedTerms ? 'Hide Complete Terms' : 'View Complete License Terms'}</span>
                    </button>
                    {expandedTerms && (
                      <pre className="mt-3 p-4 rounded-xl bg-app border border-subtle-app text-xs text-secondary-app whitespace-pre-wrap font-sans leading-relaxed max-h-56 overflow-y-auto">
                        {selectedLicense.full_terms}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                disabled={!selectedLicense || selectedLicense.is_sold || beat.is_exclusive_sold}
                onClick={() => addBeatToCart(beat, selectedLicense)}
                className="flex-1 py-4 px-6 rounded-2xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xl shadow-violet-600/25 transition"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {beat.is_exclusive_sold
                    ? 'Exclusive Rights Sold'
                    : `Add to Cart — ${selectedLicense ? formatRwf(selectedLicense.price_rwf) : ''}`}
                </span>
              </button>
              {!beat.is_exclusive_sold && selectedLicense && !selectedLicense.is_sold && (
                <button
                  type="button"
                  onClick={() => {
                    addBeatToCart(beat, selectedLicense);
                    navigate('/checkout');
                  }}
                  className="py-4 px-6 rounded-2xl border border-strong-app hover:border-violet-500/50 text-sm font-semibold transition"
                >
                  Instant Checkout
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Related Beats */}
      {related.length > 0 && (
        <section className="mt-20 pt-14 border-t border-subtle-app">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase mb-8">
            MORE IN THE FREQUENCY
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((b) => (
              <BeatCard key={b.id} beat={b} onSelectLicense={(item) => setRelatedModalBeat(item)} />
            ))}
          </div>
        </section>
      )}

      {relatedModalBeat && (
        <LicensePickerModal beat={relatedModalBeat} onClose={() => setRelatedModalBeat(null)} />
      )}
    </div>
  );
}
