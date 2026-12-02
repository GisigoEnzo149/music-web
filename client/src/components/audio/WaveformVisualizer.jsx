import { useMemo, useRef, useState } from 'react';
import { formatDuration } from '../../lib/formatters';

// Genuine PCM Waveform Component with Click-to-Seek, Drag-to-Seek, and Hover Scrub Timestamp
export default function WaveformVisualizer({
  peaks = [],
  progress = 0, // 0..1
  durationSeconds = 0,
  isActive = false,
  onSeek,
  height = 44,
  barCount = 72,
  interactive = true,
}) {
  const containerRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverRatio, setHoverRatio] = useState(null);

  const sampledBars = useMemo(() => {
    if (!Array.isArray(peaks) || peaks.length === 0) {
      // Deterministic flat baseline while decoding real audio stream
      return Array.from({ length: barCount }, () => 0.14);
    }
    if (peaks.length === barCount) return peaks;
    const out = [];
    for (let i = 0; i < barCount; i++) {
      const idx = Math.min(peaks.length - 1, Math.floor((i / barCount) * peaks.length));
      out.push(Math.max(0.08, Math.min(1, Number(peaks[idx]) || 0.12)));
    }
    return out;
  }, [peaks, barCount]);

  const computeRatio = (clientX) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handlePointerDown = (e) => {
    if (!interactive || !onSeek) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsDragging(true);
    const r = computeRatio(e.clientX);
    onSeek(r);
  };

  const handlePointerMove = (e) => {
    if (!interactive) return;
    const r = computeRatio(e.clientX);
    setHoverRatio(r);
    if (isDragging && onSeek) {
      onSeek(r);
    }
  };

  const handlePointerUp = (e) => {
    if (!interactive) return;
    if (isDragging) {
      setIsDragging(false);
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
  };

  const displayRatio = isActive ? Math.max(0, Math.min(1, progress)) : 0;

  return (
    <div
      ref={containerRef}
      role={interactive ? 'slider' : 'img'}
      aria-label="Audio waveform seek control"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(displayRatio * 100)}
      tabIndex={interactive && onSeek ? 0 : -1}
      onKeyDown={(e) => {
        if (!interactive || !onSeek) return;
        if (e.key === 'ArrowRight') onSeek(Math.min(1, displayRatio + 0.05));
        if (e.key === 'ArrowLeft') onSeek(Math.max(0, displayRatio - 0.05));
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        setHoverRatio(null);
        setIsDragging(false);
      }}
      style={{ height: `${height}px` }}
      className={`relative w-full flex items-center gap-[2px] select-none touch-none ${
        interactive && onSeek ? 'cursor-pointer group' : ''
      }`}
    >
      {sampledBars.map((amp, i) => {
        const barPos = (i + 0.5) / sampledBars.length;
        const isPlayed = isActive && barPos <= displayRatio;
        const isHovered = hoverRatio !== null && barPos <= hoverRatio;

        return (
          <span
            key={i}
            style={{
              height: `${Math.max(14, Math.round(amp * 100))}%`,
              backgroundColor: isPlayed
                ? 'var(--waveform-played)'
                : isHovered && interactive
                  ? 'rgba(167, 139, 250, 0.55)'
                  : 'var(--waveform-unplayed)',
            }}
            className="flex-1 rounded-full transition-colors duration-75"
          />
        );
      })}

      {/* Hover Scrub Timestamp Tooltip */}
      {interactive && hoverRatio !== null && durationSeconds > 0 && (
        <div
          style={{ left: `${hoverRatio * 100}%` }}
          className="pointer-events-none absolute -top-6 -translate-x-1/2 px-1.5 py-0.5 rounded bg-zinc-900 text-white font-mono-tech text-[10px] border border-white/15 shadow"
        >
          {formatDuration(hoverRatio * durationSeconds)}
        </div>
      )}
    </div>
  );
}
