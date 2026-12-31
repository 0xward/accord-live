"use client";

import { useState } from "react";
import { Check, Copy, Radio, Smartphone, X } from "lucide-react";

interface InviteRoomModalProps {
  open: boolean;
  roomId: string;
  connected: boolean;
  onClose: () => void;
}

export default function InviteRoomModal({
  open,
  roomId,
  connected,
  onClose,
}: InviteRoomModalProps) {
  const [copied, setCopied] = useState(false);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Invite Other Party"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#10141B] p-6 text-stone-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.15em] text-sky-300">
              <Smartphone className="h-3.5 w-3.5" />
              Two-Device Live Table
            </p>
            <h2 className="mt-1 font-serif text-2xl font-medium">
              Invite Party B
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/10 p-1.5 text-zinc-400 hover:text-white"
            aria-label="Close invite modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Open this link on a second phone or browser tab. Spoken utterances,
          extracted bilingual terms, and Dispute Guard resolutions synchronize
          live between both sides with no account required.
        </p>

        <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-3.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-mono uppercase tracking-wider text-zinc-400">
              Room Code
            </span>
            <span className="flex items-center gap-1.5 font-mono text-emerald-300">
              <Radio className={`h-3 w-3 ${connected ? "animate-pulse" : ""}`} />
              {connected ? "Live Sync Active" : "Ready"}
            </span>
          </div>
          <p className="mt-1 font-mono text-xl font-semibold tracking-[0.2em] text-stone-50">
            {roomId}
          </p>
          <p className="mt-2 break-all rounded-lg bg-white/[0.04] px-2.5 py-2 font-mono text-[11px] text-zinc-300">
            {shareUrl}
          </p>
        </div>

        <button
          type="button"
          onClick={copyLink}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-stone-100 px-4 py-2.5 text-xs font-semibold text-stone-950 transition hover:bg-white"
        >
          {copied ? (
            <Check className="h-4 w-4 text-emerald-700" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          {copied ? "Party B Link Copied" : "Copy Party B Room Link"}
        </button>
      </div>
    </div>
  );
}
