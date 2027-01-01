"use client";

import { useEffect, useRef } from "react";

interface AcousticRibbonProps {
  level: number;
  active: boolean;
  accent?: "ink" | "vermilion" | "forest" | "gold";
  theme?: "light" | "dark";
  statusLabel: string;
}

export default function AcousticRibbon({
  level,
  active,
  accent = "gold",
  theme = "dark",
  statusLabel,
}: AcousticRibbonProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetLevelRef = useRef(level);
  const activeRef = useRef(active);
  const accentRef = useRef(accent);
  const themeRef = useRef(theme);

  targetLevelRef.current = level;
  activeRef.current = active;
  accentRef.current = accent;
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let smoothLevel = 0.03;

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
        ? Math.max(0.24, targetLevelRef.current)
        : Math.max(0.025, targetLevelRef.current * 0.85);
      smoothLevel += (desired - smoothLevel) * 0.18;

      const midY = rect.height / 2;
      const t = now * 0.0028;
      const isDark = themeRef.current === "dark";

      // Precision hardware oscilloscope axis + ticks
      ctx.strokeStyle = isDark ? "rgba(234, 210, 154, 0.18)" : "rgba(21, 20, 18, 0.1)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(rect.width, midY);
      ctx.stroke();

      const tickCount = 12;
      for (let i = 1; i < tickCount; i += 1) {
        const x = (rect.width / tickCount) * i;
        ctx.beginPath();
        ctx.moveTo(x, midY - 3);
        ctx.lineTo(x, midY + 3);
        ctx.stroke();
      }

      const primaryStroke =
        accentRef.current === "vermilion"
          ? isDark
            ? "#e85d44"
            : "#bf341d"
          : accentRef.current === "forest"
            ? isDark
              ? "#5ec291"
              : "#19593e"
            : accentRef.current === "gold"
              ? "#ead29a"
              : isDark
                ? "#f5efe4"
                : "#151412";

      const secondaryStroke =
        accentRef.current === "vermilion"
          ? "rgba(232, 93, 68, 0.34)"
          : accentRef.current === "forest"
            ? "rgba(94, 194, 145, 0.32)"
            : accentRef.current === "gold"
              ? "rgba(234, 210, 154, 0.3)"
              : isDark
                ? "rgba(245, 239, 228, 0.24)"
                : "rgba(21, 20, 18, 0.24)";

      const layers = [
        { color: secondaryStroke, width: 1, freq: 0.024, speed: 1.5, scale: 0.72, phase: 1.2 },
        { color: primaryStroke, width: 1.7, freq: 0.017, speed: 1.0, scale: 1.0, phase: 0 },
      ];

      for (const layer of layers) {
        ctx.beginPath();
        ctx.strokeStyle = layer.color;
        ctx.lineWidth = layer.width;
        const amp = rect.height * 0.4 * smoothLevel * layer.scale;

        for (let x = 0; x <= rect.width; x += 2) {
          const normX = x / Math.max(1, rect.width);
          const env = Math.pow(Math.sin(normX * Math.PI), 1.35);
          const y =
            midY +
            (Math.sin(x * layer.freq + t * layer.speed + layer.phase) * 0.68 +
              Math.sin(x * layer.freq * 2.3 - t * layer.speed * 1.4) * 0.32) *
              amp *
              env;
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
    <div className="relative h-11 w-full">
      <canvas ref={canvasRef} className="h-full w-full" aria-label={statusLabel} />
      <span
        className={`pointer-events-none absolute right-0 top-0 font-mono text-[10px] uppercase tracking-[0.12em] ${
          theme === "dark" ? "text-[#b3aa9c]" : "text-[#8c867c]"
        }`}
      >
        {statusLabel}
      </span>
    </div>
  );
}
