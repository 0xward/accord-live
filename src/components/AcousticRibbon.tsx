"use client";

import { useEffect, useRef } from "react";

interface AcousticRibbonProps {
  level: number;
  active: boolean;
  tone: "emerald" | "sky" | "amber";
  label: string;
}

const PALETTES: Record<AcousticRibbonProps["tone"], [string, string, string]> = {
  emerald: ["rgba(45, 212, 191, 0.92)", "rgba(16, 185, 129, 0.45)", "rgba(110, 231, 183, 0.22)"],
  sky: ["rgba(96, 165, 250, 0.92)", "rgba(56, 189, 248, 0.45)", "rgba(147, 197, 253, 0.22)"],
  amber: ["rgba(251, 191, 36, 0.95)", "rgba(245, 158, 11, 0.48)", "rgba(253, 230, 138, 0.22)"],
};

export default function AcousticRibbon({
  level,
  active,
  tone,
  label,
}: AcousticRibbonProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetLevelRef = useRef(level);
  const activeRef = useRef(active);
  const toneRef = useRef(tone);

  targetLevelRef.current = level;
  activeRef.current = active;
  toneRef.current = tone;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let smoothLevel = 0.04;

    const render = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const desired = activeRef.current
        ? Math.max(0.18, targetLevelRef.current)
        : Math.max(0.035, targetLevelRef.current * 0.85);
      smoothLevel += (desired - smoothLevel) * 0.16;

      const midY = rect.height / 2;
      const colors = PALETTES[toneRef.current];
      const t = now * 0.0024;

      // Baseline hairline
      ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(rect.width, midY);
      ctx.stroke();

      // Three harmonic silk threads
      for (let layer = 0; layer < 3; layer += 1) {
        ctx.beginPath();
        ctx.strokeStyle = colors[layer];
        ctx.lineWidth = layer === 0 ? 2.1 : 1.25;

        const freq = 0.016 + layer * 0.007;
        const speed = 1 + layer * 0.45;
        const amp = (rect.height * 0.38) * smoothLevel * (1 - layer * 0.22);

        for (let x = 0; x <= rect.width; x += 3) {
          const normX = x / Math.max(1, rect.width);
          const envelope = Math.sin(normX * Math.PI);
          const wave =
            Math.sin(x * freq + t * speed + layer * 1.4) * 0.65 +
            Math.sin(x * freq * 2.15 - t * speed * 1.3) * 0.35;
          const y = midY + wave * amp * envelope;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative h-16 w-full overflow-hidden rounded-xl border border-white/[0.06] bg-black/30">
      <canvas ref={canvasRef} className="h-full w-full" aria-label={label} />
      <span className="pointer-events-none absolute right-2.5 top-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
        {label}
      </span>
    </div>
  );
}
