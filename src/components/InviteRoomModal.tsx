"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

interface InviteRoomModalProps {
  open: boolean;
  roomId: string;
  connected: boolean;
  onNewRoom?: () => void;
  onClose: () => void;
}

export default function InviteRoomModal({
  open,
  roomId,
  connected,
  onNewRoom,
  onClose,
}: InviteRoomModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?room=${encodeURIComponent(roomId)}&side=B`
      : `/?room=${roomId}&side=B`;

  const copyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#151412]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Invite Other Party"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md border border-[var(--rule-strong)] bg-[var(--paper-sheet)] p-7 text-[var(--ink)] shadow-[0_28px_80px_rgba(21,20,18,0.24)]">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--rule)] pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-faint)]">
              Two-Device Table Link
            </p>
            <h2 className="mt-1 font-serif text-2xl font-normal">
              Invite Party B
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            Close
          </button>
        </div>

        <p className="mt-4 text-[13px] leading-relaxed text-[var(--ink-muted)]">
          Every visitor starts in a private, auto-generated room. Open this link
          in a second browser tab, window, or device to sync bilingual clauses
          and redline Dispute Guards live with zero sign-in required.
        </p>

        <div className="mt-5 border-y border-[var(--rule)] py-4">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em]">
            <span className="text-[var(--ink-faint)]">Room Code</span>
            <span className="text-[var(--forest)]">
              {connected ? "● Live Sync Active" : "● Ready to Sync"}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-3">
            <p className="font-mono text-2xl font-medium tracking-[0.22em] text-[var(--ink)]">
              {roomId}
            </p>
            {onNewRoom && (
              <button
                type="button"
                onClick={() => {
                  setCopied(false);
                  onNewRoom();
                }}
                className="btn-tactile inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em]"
              >
                <RefreshCw className="h-3 w-3" strokeWidth={1.85} />
                <span>New Room Code</span>
              </button>
            )}
          </div>
          <p className="mt-2.5 break-all bg-[var(--paper-tint)] px-3 py-2 font-mono text-[11px] text-[var(--ink-muted)]">
            {shareUrl}
          </p>
        </div>

        <button
          type="button"
          onClick={copyLink}
          className="mt-5 w-full cursor-pointer bg-[var(--ink)] px-4 py-3 font-mono text-xs uppercase tracking-[0.14em] text-[var(--paper-sheet)] transition hover:bg-[#2c2a26]"
        >
          {copied ? "Party B Link Copied ✓" : "Copy Party B Link"}
        </button>
      </div>
    </div>
  );
}
