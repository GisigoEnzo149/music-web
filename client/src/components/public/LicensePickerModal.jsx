import { useState } from 'react';
import { X, Check, ShieldCheck, ShoppingBag, FileText, Lock } from 'lucide-react';
import { useCart } from '../../contexts/CartContext';
import { formatRwf } from '../../lib/formatters';

export default function LicensePickerModal({ beat, onClose }) {
  const { addBeatToCart } = useCart();
  const licenses = beat?.licenses || [];
  const firstAvailable = licenses.find((l) => !l.is_sold) || licenses[0] || null;
  const [selectedId, setSelectedId] = useState(firstAvailable?.id || null);
  const [showFullTerms, setShowFullTerms] = useState(false);

  if (!beat) return null;

  const selectedLicense = licenses.find((l) => l.id === selectedId) || firstAvailable;

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Select license for ${beat.title}`}
        className="bg-surface-app border border-strong-app rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-8"
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-subtle-app flex items-center justify-between gap-4 bg-secondary-app">
          <div className="flex items-center gap-3.5 min-w-0">
            {beat.artwork_url && (
              <img
                src={beat.artwork_url}
                alt={beat.title}
                className="w-12 h-12 rounded-xl object-cover border border-subtle-app shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="font-mono-tech text-[11px] uppercase tracking-widest text-violet-400">
                Select Beat License
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold truncate">{beat.title}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-subtle-app text-secondary-app hover:text-primary-app"
            aria-label="Close license selector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          {licenses.length === 0 ? (
            <p className="text-sm text-secondary-app py-6 text-center">
              No active licenses are currently configured for this beat.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {licenses.map((lic) => {
                  const isSelected = selectedLicense?.id === lic.id;
                  const disabled = lic.is_sold || beat.is_exclusive_sold;
                  return (
                    <button
                      key={lic.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedId(lic.id)}
                      className={`text-left p-4 rounded-xl border transition relative ${
                        disabled
                          ? 'opacity-50 cursor-not-allowed border-subtle-app bg-secondary-app'
                          : isSelected
                            ? 'border-violet-500 bg-violet-500/12 shadow-lg shadow-violet-600/10'
                            : 'border-subtle-app bg-secondary-app hover:border-violet-500/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono-tech text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-elevated-app text-violet-400">
                            {lic.tier_type}
                          </span>
                          <div className="font-bold text-sm text-primary-app mt-1.5">{lic.name}</div>
                        </div>
                        {disabled ? (
                          <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 uppercase">
                            Sold
                          </span>
                        ) : (
                          isSelected && (
                            <span className="w-5 h-5 rounded-full bg-violet-600 text-white flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )
                        )}
                      </div>
                      <div className="mt-3 font-mono-tech text-base font-bold text-primary-app">
                        {formatRwf(lic.price_rwf)}
                      </div>
                      <div className="mt-1 text-xs text-muted-app truncate">
                        {lic.delivery_formats || 'MP3 + WAV'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected License Rights Breakdown */}
              {selectedLicense && (
                <div className="p-4 sm:p-5 rounded-xl bg-secondary-app border border-subtle-app space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-violet-400" />
                      <span>{selectedLicense.name} — Usage Terms</span>
                    </h4>
                    {selectedLicense.is_exclusive && (
                      <span className="font-mono-tech text-[10px] uppercase px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Exclusive Ownership Transfer
                      </span>
                    )}
                  </div>

                  {selectedLicense.description && (
                    <p className="text-xs text-secondary-app leading-relaxed">
                      {selectedLicense.description}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                    <div className="p-2.5 rounded-lg bg-elevated-app">
                      <span className="text-muted-app block text-[10px] uppercase font-mono-tech">
                        Delivery Files
                      </span>
                      <span className="font-medium text-primary-app">
                        {selectedLicense.delivery_formats || 'High-Resolution Audio'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-elevated-app">
                      <span className="text-muted-app block text-[10px] uppercase font-mono-tech">
                        Streaming Cap
                      </span>
                      <span className="font-medium text-primary-app">
                        {selectedLicense.streaming_limit || 'Unlimited Audio Streams'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-elevated-app">
                      <span className="text-muted-app block text-[10px] uppercase font-mono-tech">
                        Distribution / Copies
                      </span>
                      <span className="font-medium text-primary-app">
                        {selectedLicense.distribution_limit || 'Commercial Distribution Permitted'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-elevated-app">
                      <span className="text-muted-app block text-[10px] uppercase font-mono-tech">
                        Producer Credit
                      </span>
                      <span className="font-medium text-primary-app">
                        {selectedLicense.credit_requirement || 'Prod. by A$AP Sky'}
                      </span>
                    </div>
                  </div>

                  {selectedLicense.full_terms && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowFullTerms((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs text-violet-400 hover:text-violet-300 font-medium mt-1"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{showFullTerms ? 'Hide Full License Agreement' : 'Read Full License Agreement'}</span>
                      </button>
                      {showFullTerms && (
                        <pre className="mt-2 p-3 rounded-lg bg-app border border-subtle-app text-[11px] text-secondary-app whitespace-pre-wrap font-sans leading-relaxed max-h-40 overflow-y-auto">
                          {selectedLicense.full_terms}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-subtle-app bg-secondary-app flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-muted-app">
            <Lock className="w-3.5 h-3.5 text-violet-400" />
            <span>Untagged private master delivered after verified payment</span>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-subtle-app text-xs font-semibold text-secondary-app hover:text-primary-app"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedLicense || selectedLicense.is_sold || beat.is_exclusive_sold}
              onClick={() => {
                addBeatToCart(beat, selectedLicense);
                onClose();
              }}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-sm font-semibold flex items-center gap-2 shadow-lg shadow-violet-600/25"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                Add License {selectedLicense ? `— ${formatRwf(selectedLicense.price_rwf)}` : ''}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
