"use client";

interface LanguageFlagProps {
  code: string;
  className?: string;
}

/**
 * Minimalist flat inline SVG flags for all 10 supported languages.
 * Avoids OS-dependent regional indicator emojis (which render as "ID"/"JP" on Windows).
 */
export default function LanguageFlag({ code, className = "h-[11px] w-4" }: LanguageFlagProps) {
  const normalized = code.toLowerCase();
  const baseClass = `inline-block shrink-0 rounded-[2px] ring-1 ring-black/20 ${className}`;

  switch (normalized) {
    case "id":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="7" fill="#CE1126" />
          <rect y="7" width="20" height="7" fill="#FFFFFF" />
        </svg>
      );

    case "en":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="14" fill="#FFFFFF" />
          <rect y="0" width="20" height="2" fill="#B22234" />
          <rect y="4" width="20" height="2" fill="#B22234" />
          <rect y="8" width="20" height="2" fill="#B22234" />
          <rect y="12" width="20" height="2" fill="#B22234" />
          <rect width="9" height="8" fill="#3C3B6E" />
          <circle cx="2.2" cy="2" r="0.65" fill="#FFFFFF" />
          <circle cx="4.5" cy="2" r="0.65" fill="#FFFFFF" />
          <circle cx="6.8" cy="2" r="0.65" fill="#FFFFFF" />
          <circle cx="3.35" cy="4" r="0.65" fill="#FFFFFF" />
          <circle cx="5.65" cy="4" r="0.65" fill="#FFFFFF" />
          <circle cx="2.2" cy="6" r="0.65" fill="#FFFFFF" />
          <circle cx="4.5" cy="6" r="0.65" fill="#FFFFFF" />
          <circle cx="6.8" cy="6" r="0.65" fill="#FFFFFF" />
        </svg>
      );

    case "ja":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="14" fill="#FFFFFF" />
          <circle cx="10" cy="7" r="3.8" fill="#BC002D" />
        </svg>
      );

    case "es":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="14" fill="#AA151B" />
          <rect y="3.5" width="20" height="7" fill="#F1BF00" />
          <rect x="4.5" y="5.1" width="2.4" height="3.8" rx="0.5" fill="#AA151B" />
        </svg>
      );

    case "fr":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="6.67" height="14" fill="#002395" />
          <rect x="6.67" width="6.67" height="14" fill="#FFFFFF" />
          <rect x="13.33" width="6.67" height="14" fill="#ED2939" />
        </svg>
      );

    case "zh":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="14" fill="#DE2910" />
          <polygon
            points="4.2,2.2 4.85,4.15 6.9,4.15 5.25,5.35 5.88,7.3 4.2,6.1 2.52,7.3 3.15,5.35 1.5,4.15 3.55,4.15"
            fill="#FFDE00"
          />
          <circle cx="8.2" cy="2.3" r="0.65" fill="#FFDE00" />
          <circle cx="9.4" cy="3.9" r="0.65" fill="#FFDE00" />
          <circle cx="9.4" cy="5.9" r="0.65" fill="#FFDE00" />
          <circle cx="8.2" cy="7.5" r="0.65" fill="#FFDE00" />
        </svg>
      );

    case "ko":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="14" fill="#FFFFFF" />
          <path d="M10 3.5 A3.5 3.5 0 0 1 10 10.5 A1.75 1.75 0 0 1 10 7 A1.75 1.75 0 0 0 10 3.5 Z" fill="#CD2E3A" />
          <path d="M10 10.5 A3.5 3.5 0 0 1 10 3.5 A1.75 1.75 0 0 1 10 7 A1.75 1.75 0 0 0 10 10.5 Z" fill="#0047A0" />
          <path d="M10 3.5 A3.5 3.5 0 0 0 6.5 7 A1.75 1.75 0 0 0 10 7 A1.75 1.75 0 0 1 13.5 7 A3.5 3.5 0 0 0 10 3.5 Z" fill="#CD2E3A" />
          <g stroke="#151412" strokeWidth="0.9" strokeLinecap="square">
            <line x1="3" y1="3.4" x2="5.4" y2="1.8" />
            <line x1="3.8" y1="4.6" x2="6.2" y2="3" />
            <line x1="14.6" y1="1.8" x2="17" y2="3.4" />
            <line x1="13.8" y1="3" x2="16.2" y2="4.6" />
            <line x1="3" y1="10.6" x2="5.4" y2="12.2" />
            <line x1="3.8" y1="9.4" x2="6.2" y2="11" />
            <line x1="14.6" y1="12.2" x2="17" y2="10.6" />
            <line x1="13.8" y1="11" x2="16.2" y2="9.4" />
          </g>
        </svg>
      );

    case "de":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="4.67" fill="#151412" />
          <rect y="4.67" width="20" height="4.67" fill="#DD0000" />
          <rect y="9.33" width="20" height="4.67" fill="#FFCE00" />
        </svg>
      );

    case "vi":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="14" fill="#DA251D" />
          <polygon
            points="10,3.1 11.1,6.4 14.6,6.4 11.75,8.45 12.85,11.7 10,9.7 7.15,11.7 8.25,8.45 5.4,6.4 8.9,6.4"
            fill="#FFFF00"
          />
        </svg>
      );

    case "th":
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="14" fill="#A51931" />
          <rect y="2.33" width="20" height="9.34" fill="#F4F5F8" />
          <rect y="4.67" width="20" height="4.66" fill="#2D2A4A" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 20 14" className={baseClass} aria-hidden="true">
          <rect width="20" height="14" fill="#2a2621" />
          <circle cx="10" cy="7" r="4" fill="none" stroke="#ead29a" strokeWidth="1.2" />
          <line x1="6" y1="7" x2="14" y2="7" stroke="#ead29a" strokeWidth="1" />
        </svg>
      );
  }
}

export function getPartyInitials(name: string, fallback: string): string {
  const cleaned = name.trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
