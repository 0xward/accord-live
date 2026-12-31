# AccordLive

**Speak your language. Hear their voice. Catch every hidden ambiguity before you shake on it.**

Built for the **Google DeepMind × Cerebral Valley — Build the Future with the Gemini API Hackathon** (Dec 31, 2026 – Jan 10, 2027).

---

## Problem Solved

Millions of cross-border craft exporters, independent designers, freelancers, property hosts, and local merchants negotiate deals across languages every day. Standard translation tools fail in real commercial negotiations because they flatten binding nuances—turning *"ready to ship in 2 weeks (FOB)"* into *"delivered in 2 weeks"*, *"flexible revisions within reason"* into *"unlimited revisions"*, or leaving deposits, utilities, and IP ownership unspoken until money is already lost.

## Who It Helps

- Small & medium exporters and artisans (e.g., Indonesian furniture workshops negotiating with overseas buyers)
- Cross-border freelancers, designers, and agencies
- Property hosts, long-stay renters, and local service providers dealing with international clients

## How It Works

AccordLive combines **three specialized Gemini API capabilities** in a single real-time split-table negotiation surface:

```text
[Live Mic 16kHz PCM] ──► gemini-4-live-translate (BidiGenerateContent + Ephemeral Token)
                            ├─ Real-time voice-replicated audio (24kHz PCM, <2s)
                            └─ Live input + output transcripts
                                       │
                    ┌──────────────────┴──────────────────┐
                    ▼                                     ▼
        gemini-helium (Interactions API)      gemini-decision-2 (Decisions API)
        • Compiles structured bilingual       • Evaluates 7 independent risk criteria
          deal terms (Party A | Party B)        in one pass (0 output tokens):
        • Tracks quote provenance               - semantic_drift (noul)
        • Generates 2 concrete bilingual        - delivery_incoterm_risk (noul)
          clarification options per trap        - payment_refund_risk (noul)
                                                - timeline_mismatch (noul)
                                                - hidden_cost_scope_trap (noul)
                                                - primary_hazard (choice)
                                                - deal_readiness (score 1–5)
                    └──────────────────┬──────────────────┘
                                       ▼
                     [Living Accord Strip + Dispute Guard]
                     Resolve ambiguity → re-audit risk drop → Export Verified Memo
```

### Key Capabilities

1. **Real-Time Voice-Replicated Translation (`gemini-4-live-translate`):** Browser `AudioWorklet` captures 16 kHz mono PCM and streams via short-lived server-minted ephemeral tokens (`POST /api/translate/token`) to `BidiGenerateContentConstrained`, playing back 24 kHz translated audio while preserving the speaker's vocal timbre.
2. **Bilingual Accord Compiler (`gemini-helium`, Interactions API):** Extracts and maintains synchronized deal terms (`price`, `quantity`, `timeline`, `delivery`, `payment`, `warranty`, `scope`) in both languages with strict JSON schema output.
3. **Calibrated Misunderstanding Guard (`gemini-decision-2`, Decisions API):** Computes calibrated probabilities (`noul`, `choice`, `score`, `confidence`) with zero output tokens—never relying on uncalibrated LLM self-grading. When a trap is intercepted, Dispute Guard surfaces dual-language clarification pills and re-runs `gemini-decision-2` after confirmation to prove residual risk dropped.
4. **Zero-Friction Judging & Real-World Usability:**
   - **Live Voice Mode:** Speak directly into Party A or Party B microphone with 60 FPS reactive acoustic ribbons.
   - **Guided Rehearsal Scenarios:** Three realistic cross-border negotiations (*Jepara Teak Export ID↔EN*, *Tokyo Design Retainer JA↔EN*, *Ubud Villa Lease ID↔FR*) that call the live Gemini API at runtime (including `gemini-3.8-flash-lite-tts` translated voice playback) so anyone can test solo without a microphone.
   - **Two-Device Live Room:** Share an instant room link (`?room=...&side=B`) synchronized over SSE so two people can negotiate face-to-face on separate devices.
   - **Verified Bilingual Memo & Cloud Archive:** Export Markdown or print-to-PDF showing before/after calibrated risk proof, or optionally sign in with Google to archive verified accords to Firestore.

---

## Local Development

```bash
npm install
cp .env.example .env.local
# Set GEMINI_API_KEY in .env.local (Google AI Studio Free Tier supports all models used)
npm run dev
```

Open `http://localhost:8080`.

### Production Build

```bash
npm run typecheck
npm run build
npm start
```

## Architecture Overview

```text
public/
  audio-capture-worklet.js           16kHz PCM AudioWorklet resampler + RMS meter
src/
  app/
    page.tsx                         Zero-login entry rendering AccordStage
    layout.tsx                       Editorial typography (Fraunces, Plus Jakarta Sans, JetBrains Mono)
    api/
      translate/token/route.ts       Ephemeral auth token minting for gemini-4-live-translate
      accord/process-turn/route.ts   gemini-helium compiler + gemini-decision-2 audit + TTS
      accord/resolve/route.ts        Bilingual guard resolution + runtime risk re-verification
      rooms/[roomId]/route.ts        Two-device SSE room synchronization
      health/route.ts                Runtime readiness and active model check
  components/
    AccordStage.tsx                  Split-table live negotiation surface & drawers
    AcousticRibbon.tsx               60 FPS HTML5 Canvas reactive waveform
    DisputeGuardCard.tsx             Calibrated ambiguity interception & resolution card
    AccordMemoModal.tsx              Printable verified bilingual memo & archive export
    InviteRoomModal.tsx              Two-device room invite dialog
  lib/
    gemini.ts                        Typed @google/genai SDK client (v1beta)
    live-translate-client.ts         Browser WebSocket + Web Audio ring-buffer player
    firebase.ts                      Firebase Auth + Firestore Enterprise client
    scenarios.ts                     Three cross-border negotiation presets
    room-store.ts                    Ephemeral SSE room fan-out store
    types.ts                         Shared TypeScript domain types
```

## License

MIT
