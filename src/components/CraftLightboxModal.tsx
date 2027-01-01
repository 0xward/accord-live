"use client";

import { useEffect, useState } from "react";
import { ImagePlus, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

export interface LightboxImageData {
  src: string;
  title: string;
  lotCode?: string;
  origin?: string;
  specLine?: string;
  canChangePhoto?: boolean;
}

interface CraftLightboxModalProps {
  image: LightboxImageData | null;
  onClose: () => void;
  onChangePhoto?: () => void;
}

const ZOOM_STEPS = [1, 1.5, 2, 2.75];

export default function CraftLightboxModal({
  image,
  onClose,
  onChangePhoto,
}: CraftLightboxModalProps) {
  const [zoomIndex, setZoomIndex] = useState(0);

  useEffect(() => {
    setZoomIndex(0);
  }, [image?.src]);

  useEffect(() => {
    if (!image) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "+" || e.key === "=") {
        setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1));
      } else if (e.key === "-") {
        setZoomIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [image, onClose]);

  if (!image) return null;

  const zoom = ZOOM_STEPS[zoomIndex] ?? 1;
  const canZoomOut = zoomIndex > 0;
  const canZoomIn = zoomIndex < ZOOM_STEPS.length - 1;

  const toggleClickZoom = () => {
    setZoomIndex((i) => (i === 0 ? 2 : 0));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#12100e]/85 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${image.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[4px] border border-[#3a352e] bg-[#181613] text-[#f2ece1] shadow-[0_32px_90px_rgba(0,0,0,0.65)]">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2e2a24] bg-[#141210] px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            {image.lotCode && (
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--gold)]">
                {image.lotCode}
                {image.origin ? ` · ${image.origin}` : ""}
              </p>
            )}
            <h2 className="truncate font-serif text-lg font-normal text-[#f7f2e7] sm:text-xl">
              {image.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            <button
              type="button"
              disabled={!canZoomOut}
              onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}
              aria-label="Zoom out"
              className="btn-dark-tactile inline-flex items-center justify-center p-2 disabled:opacity-40"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[52px] text-center tabular text-[#cfc6b7]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              disabled={!canZoomIn}
              onClick={() => setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
              aria-label="Zoom in"
              className="btn-dark-tactile inline-flex items-center justify-center p-2 disabled:opacity-40"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            {zoomIndex > 0 && (
              <button
                type="button"
                onClick={() => setZoomIndex(0)}
                aria-label="Reset zoom"
                title="Reset zoom to 100%"
                className="btn-dark-tactile inline-flex items-center justify-center p-2"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close photo preview"
              className="ml-1 inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--gold)]/50 bg-[#2a251f] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--gold)] transition hover:border-[var(--gold)] hover:bg-[#352f27]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Zoomable Photo Stage */}
        <div className="relative flex-1 overflow-auto bg-[#0f0e0c] p-3 sm:p-5">
          <div className="flex min-h-[320px] items-center justify-center">
            <img
              src={image.src}
              alt={image.title}
              onClick={toggleClickZoom}
              style={{
                width: zoom === 1 ? "auto" : `${Math.round(zoom * 100)}%`,
                maxWidth: zoom === 1 ? "100%" : "none",
                maxHeight: zoom === 1 ? "68vh" : "none",
              }}
              className={`rounded-[3px] border border-white/10 object-contain shadow-[0_12px_40px_rgba(0,0,0,0.5)] transition-all duration-200 ${
                zoom === 1 ? "cursor-zoom-in" : "cursor-zoom-out"
              }`}
            />
          </div>
        </div>

        {/* Bottom Caption Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2e2a24] bg-[#141210] px-4 py-2.5 sm:px-5">
          <p className="font-mono text-[10.5px] text-[#a9a091]">
            {image.specLine
              ? `${image.specLine} · Click image to toggle 200% zoom`
              : "Click image or use + / − buttons to inspect woodgrain & workshop details"}
          </p>
          {image.canChangePhoto && onChangePhoto && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onChangePhoto();
              }}
              className="btn-dark-tactile inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--gold)]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Change Photo</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
