import { useEffect, useRef } from 'react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import { useTheme } from '../../contexts/ThemeContext';

// Custom 3D Sound Sculpture & Spatial Frequency Environment
// Responds to desktop mouse parallax AND real Web Audio API FFT frequency analysis
export default function SoundSculptureCanvas({ className = '' }) {
  const canvasRef = useRef(null);
  const { getFrequencyMetrics } = useAudioPlayer();
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    let animId;
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      width = rect ? rect.width : window.innerWidth;
      height = rect ? rect.height : 640;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const onMouseMove = (e) => {
      if (prefersReducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      pointer.targetX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointer.targetY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });

    // Build 3D toroidal acoustic knot vertices + ambient dust particles
    const isCompact = window.innerWidth < 768;
    const ringSegments = isCompact ? 56 : 88;
    const tubeSegments = isCompact ? 14 : 20;

    const particles = Array.from({ length: isCompact ? 28 : 58 }, (_, i) => ({
      angle: (i / 58) * Math.PI * 2,
      radius: 170 + (i % 7) * 34,
      yOffset: ((i % 11) - 5) * 28,
      speed: 0.0014 + (i % 5) * 0.0004,
      size: 1.2 + (i % 3) * 0.8,
    }));

    let t = 0;

    const project3D = (x, y, z, fov, cx, cy) => {
      const scale = fov / (fov + z + 420);
      return {
        x: cx + x * scale,
        y: cy + y * scale,
        scale,
        z,
      };
    };

    const rotatePoint = (x, y, z, rx, ry, rz) => {
      // Rotate X
      let y1 = y * Math.cos(rx) - z * Math.sin(rx);
      let z1 = y * Math.sin(rx) + z * Math.cos(rx);
      // Rotate Y
      let x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
      let z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);
      // Rotate Z
      let x3 = x2 * Math.cos(rz) - y1 * Math.sin(rz);
      let y3 = x2 * Math.sin(rz) + y1 * Math.cos(rz);
      return { x: x3, y: y3, z: z2 };
    };

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);

      const metrics = getFrequencyMetrics ? getFrequencyMetrics() : { active: false, bass: 0, mid: 0, high: 0 };
      const bass = metrics.active ? metrics.bass : 0;
      const mid = metrics.active ? metrics.mid : 0;
      const high = metrics.active ? metrics.high : 0;

      pointer.x += (pointer.targetX - pointer.x) * 0.05;
      pointer.y += (pointer.targetY - pointer.y) * 0.05;

      if (!prefersReducedMotion) {
        t += 0.009 + bass * 0.026;
      }

      const cx = width * (width >= 1024 ? 0.67 : 0.5);
      const cy = height * 0.5;
      const baseRadius = Math.min(width, height) * (width >= 1024 ? 0.25 : 0.28);
      const fov = 520;

      const isLight = theme === 'light';
      const primaryRgb = isLight ? '109, 40, 217' : '139, 92, 246';
      const highlightRgb = isLight ? '76, 29, 149' : '196, 181, 253';

      // Ambient acoustic core glow reacting to actual sub-bass intensity
      const glowRadius = baseRadius * (1.85 + bass * 0.65);
      const grad = ctx.createRadialGradient(
        cx + pointer.x * 24,
        cy + pointer.y * 24,
        baseRadius * 0.1,
        cx,
        cy,
        glowRadius
      );
      grad.addColorStop(0, `rgba(${primaryRgb}, ${isLight ? 0.22 + bass * 0.2 : 0.34 + bass * 0.28})`);
      grad.addColorStop(0.55, `rgba(91, 33, 182, ${isLight ? 0.07 : 0.12 + mid * 0.12})`);
      grad.addColorStop(1, 'rgba(7, 7, 8, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const rx = 0.52 + pointer.y * 0.38 + Math.sin(t * 0.6) * 0.14;
      const ry = t * 0.55 + pointer.x * 0.45;
      const rz = Math.cos(t * 0.35) * 0.18;

      // Draw 3D Toroidal Harmonic Sculpture
      for (let i = 0; i < ringSegments; i++) {
        const u = (i / ringSegments) * Math.PI * 2;
        const nextU = ((i + 1) / ringSegments) * Math.PI * 2;

        // Modulate sculpture geometry with real audio frequency bin if playing
        const binVal =
          metrics.active && metrics.bins
            ? metrics.bins[i % metrics.bins.length] / 255
            : 0;

        const harmonicWave =
          Math.sin(u * 3 + t * 1.8) * (baseRadius * 0.11 + bass * baseRadius * 0.24) +
          binVal * baseRadius * 0.18;

        const R = baseRadius + harmonicWave;
        const tubeR = baseRadius * (0.31 + mid * 0.14);

        ctx.beginPath();
        for (let j = 0; j <= tubeSegments; j += 2) {
          const v = (j / tubeSegments) * Math.PI * 2;
          const x = (R + tubeR * Math.cos(v)) * Math.cos(u);
          const y = (R + tubeR * Math.cos(v)) * Math.sin(u);
          const z = tubeR * Math.sin(v) + Math.cos(u * 2 + t) * 22;

          const rot = rotatePoint(x, y, z, rx, ry, rz);
          const p = project3D(rot.x, rot.y, rot.z, fov, cx, cy);
          if (j === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }

        const depthAlpha = 0.16 + 0.22 * Math.sin(u + ry) + binVal * 0.35;
        ctx.strokeStyle =
          i % 4 === 0
            ? `rgba(${highlightRgb}, ${Math.max(0.08, Math.min(0.78, depthAlpha + 0.15))})`
            : `rgba(${primaryRgb}, ${Math.max(0.06, Math.min(0.52, depthAlpha))})`;
        ctx.lineWidth = i % 4 === 0 ? 1.35 : 0.85;
        ctx.stroke();

        // Connect longitudinal spine Ribbons
        if (i % 2 === 0) {
          const spineX1 = (R + tubeR) * Math.cos(u);
          const spineY1 = (R + tubeR) * Math.sin(u);
          const spineX2 = (R + tubeR) * Math.cos(nextU);
          const spineY2 = (R + tubeR) * Math.sin(nextU);
          const r1 = rotatePoint(spineX1, spineY1, 0, rx, ry, rz);
          const r2 = rotatePoint(spineX2, spineY2, 0, rx, ry, rz);
          const p1 = project3D(r1.x, r1.y, r1.z, fov, cx, cy);
          const p2 = project3D(r2.x, r2.y, r2.z, fov, cx, cy);

          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.strokeStyle = `rgba(${highlightRgb}, ${0.22 + high * 0.45})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }

      // Outer Orbital Frequency Ring
      ctx.beginPath();
      const orbitPoints = 96;
      for (let k = 0; k <= orbitPoints; k++) {
        const a = (k / orbitPoints) * Math.PI * 2;
        const bin =
          metrics.active && metrics.bins
            ? metrics.bins[k % metrics.bins.length] / 255
            : 0;
        const orbitR = baseRadius * 1.56 + bin * 38;
        const ox = Math.cos(a) * orbitR;
        const oy = Math.sin(a) * orbitR * 0.36;
        const oz = Math.sin(a) * orbitR * 0.85;
        const rot = rotatePoint(ox, oy, oz, rx * 0.6, -ry * 0.5, 0.32);
        const proj = project3D(rot.x, rot.y, rot.z, fov, cx, cy);
        if (k === 0) ctx.moveTo(proj.x, proj.y);
        else ctx.lineTo(proj.x, proj.y);
      }
      ctx.strokeStyle = `rgba(${primaryRgb}, ${0.28 + bass * 0.4})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Spatial Frequency Particles
      for (const pt of particles) {
        if (!prefersReducedMotion) {
          pt.angle += pt.speed * (1 + bass * 3.2);
        }
        const px = Math.cos(pt.angle) * pt.radius;
        const pz = Math.sin(pt.angle) * pt.radius;
        const py = pt.yOffset + Math.sin(t + pt.angle * 2) * 14;
        const rot = rotatePoint(px, py, pz, rx * 0.4, ry * 0.3, 0);
        const proj = project3D(rot.x, rot.y, rot.z, fov, cx, cy);
        const alpha = Math.max(0.12, Math.min(0.85, proj.scale * (0.65 + high * 0.6)));
        ctx.fillStyle = `rgba(${highlightRgb}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, pt.size * proj.scale * (1 + bass * 0.7), 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [getFrequencyMetrics, theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
