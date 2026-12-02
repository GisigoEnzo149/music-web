import { useRef, useState } from 'react';
import { UploadCloud, CheckCircle2, AlertTriangle, RefreshCw, X, Lock, Globe } from 'lucide-react';
import { uploadAdminMediaFile } from '../../lib/audioWaveform';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { formatBytes } from '../../lib/formatters';

export default function AdminFileUploadZone({
  label,
  helperText,
  accept,
  mediaCategory,
  isPrivate = false,
  currentUrl = '',
  currentFilename = '',
  currentSize = 0,
  associatedType = null,
  associatedId = null,
  associatedTitle = null,
  onUploaded,
  onClear,
}) {
  const { token } = useAdminAuth();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [lastFile, setLastFile] = useState(null);

  const startUpload = async (file) => {
    if (!file) return;
    setLastFile(file);
    setError(null);
    setUploading(true);
    setProgress(2);

    try {
      const mediaRecord = await uploadAdminMediaFile({
        file,
        mediaCategory,
        token,
        associatedType,
        associatedId,
        associatedTitle,
        onProgress: (pct) => setProgress(pct),
      });
      await onUploaded?.(mediaRecord, file);
    } catch (err) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-primary-app">{label}</label>
        <span
          className={`inline-flex items-center gap-1 font-mono-tech text-[10px] uppercase px-2 py-0.5 rounded ${
            isPrivate
              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              : 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
          }`}
        >
          {isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
          {isPrivate ? 'Private Vault' : 'Public CDN'}
        </span>
      </div>

      {helperText && <p className="text-xs text-muted-app">{helperText}</p>}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) startUpload(f);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        className={`rounded-2xl border-2 border-dashed p-5 transition cursor-pointer ${
          dragging
            ? 'border-violet-500 bg-violet-500/10'
            : 'border-subtle-app bg-secondary-app hover:border-violet-500/40'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) startUpload(f);
            e.target.value = '';
          }}
        />

        {uploading ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-primary-app truncate">
                Uploading {lastFile?.name}...
              </span>
              <span className="font-mono-tech text-violet-400">{progress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-elevated-app overflow-hidden">
              <div
                style={{ width: `${progress}%` }}
                className="h-full bg-violet-500 transition-all duration-150"
              />
            </div>
          </div>
        ) : currentUrl || currentFilename ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {!isPrivate &&
              currentUrl &&
              /\.(jpg|jpeg|png|webp)$/i.test(currentUrl.split('?')[0]) ? (
                <img
                  src={currentUrl}
                  alt="Uploaded preview"
                  className="w-14 h-14 rounded-xl object-cover border border-subtle-app shrink-0"
                />
              ) : (
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-primary-app truncate">
                  {currentFilename || currentUrl.split('/').pop()}
                </div>
                {currentSize > 0 && (
                  <div className="font-mono-tech text-[11px] text-muted-app">
                    {formatBytes(currentSize)}
                  </div>
                )}
                <div className="text-[11px] text-violet-400 mt-0.5">Click or drop file to replace</div>
              </div>
            </div>
            {onClear && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                className="p-1.5 rounded-lg border border-subtle-app text-muted-app hover:text-rose-400"
                aria-label="Remove uploaded file"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center py-2">
            <UploadCloud className="w-7 h-7 text-violet-400 mb-2" />
            <div className="text-xs font-semibold text-primary-app">
              Click to select or drag & drop file
            </div>
            <div className="text-[11px] text-muted-app mt-0.5 font-mono-tech">{accept}</div>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          {lastFile && (
            <button
              type="button"
              onClick={() => startUpload(lastFile)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/25 hover:bg-rose-500/40 text-white font-semibold shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
