# AccordLive

**Speak your language. Hear their voice. Catch every hidden ambiguity and contract contradiction before you shake on it.**

Built for the **Google DeepMind × Cerebral Valley — Build the Future with the Gemini API Hackathon** (Dec 31, 2026 – Jan 10, 2027).

---

## Problem Solved

Millions of cross-border craft exporters, independent studios, freelancers, property hosts, and local merchants negotiate deals across languages every day. Standard translation tools fail in real commercial negotiations because they flatten legally binding nuances—turning *"ready to ship in 2 weeks (FOB Semarang)"* into *"delivered to Los Angeles in 2 weeks"*, letting a counterparty verbally promise *"everything is covered"* while the written pro-forma invoice excludes ocean freight, customs duties, and insurance, or leaving IP ownership and revision caps unspoken until money is already lost.

## Who It Helps

- Small & medium exporters and artisans (e.g., Indonesian furniture workshops negotiating with overseas buyers)
- Cross-border design studios, freelancers, and engineering agencies
- Property hosts, long-stay renters, and local merchants negotiating international contracts

## How It Works

AccordLive orchestrates **four specialized Gemini API capabilities** in a single real-time Swiss Broadsheet × Braun Acoustic Bridge negotiation table:

```text
[Live Mic 16kHz PCM] ──► gemini-4-live-translate (BidiGenerateContent + Ephemeral Token)
                            ├─ Real-time voice-replicated audio (24kHz PCM, <2s)
                            └─ Live input + output transcripts
                                       │
[Attached PDF / Photo] ──► gemini-helium (Multimodal Document Indexing)
                            └─ Extracts numbered binding clauses + deal value
                                       │
          ┌────────────────────────────┼────────────────────────────┐
          ▼                            ▼                            ▼
gemini-helium (Interactions)   gemini-decision-2 (Decisions)   gemini-helium + Google Search
• Compiles bilingual clauses   • Evaluates 8 criteria (0 out   • Quantifies real-time USD
• Cross-checks spoken claims     tokens, calibrated prob):       financial exposure at risk
  against attached contract      - semantic_drift                (freight, tariffs, FX,
  with exact § section proof     - document_contradiction         revision/scope burn)
• Drafts bilingual diplomatic    - delivery_incoterm_risk      • Surfaces itemized cost
  counter-offers (3 stances)     - payment_refund_risk           breakdown + grounded URLs
  voiced via                     - timeline_mismatch
  gemini-3.8-flash-lite-tts      - hidden_cost_scope_trap
                                 - primary_hazard (choice)
                                 - deal_readiness (score 1–5)
          └────────────────────────────┼────────────────────────────┘
                                       ▼
          [Living Bilingual Accord Sheet + Vermilion Redline Intercept]
          Speak & lock counter-offer → Re-verify risk drop → Seal SHA-256 Addendum
```

### Key Capabilities

1. **Real-Time Voice-Replicated Translation (`gemini-4-live-translate`):** Browser `AudioWorklet` captures 16 kHz mono PCM and streams via short-lived server-minted ephemeral tokens (`POST /api/translate/token`) to `BidiGenerateContentConstrained`, playing back 24 kHz translated audio while preserving the speaker's vocal timbre.
2. **Multimodal Spoken-vs-Document Contradiction Guard (`gemini-helium`):** Upload any commercial quote, pro-forma invoice, or lease (PDF, photo, or TXT)—or inspect the pre-attached commercial dossier for each preset scenario. Every spoken turn is cross-checked in real time against the written document; contradictions trigger a source-cited vermilion redline showing exact `Written Document (§Section)` vs. `Spoken Claim`.
3. **Live Financial Exposure & Landed-Cost Grounding (`gemini-helium` + Google Search):** Whenever a dispute or contradiction is detected, AccordLive grounds current freight, tariff, tax, or scope-creep costs via Google Search and computes the exact dollar amount at risk (`$X,XXX at risk`, `% of deal`), itemized line items, and cumulative dollars protected once resolved.
4. **Calibrated Misunderstanding Guard (`gemini-decision-2`, Decisions API):** Computes calibrated probabilities (`noul`, `choice`, `score`, `confidence`) across 6 risk signals + primary hazard + deal readiness with **0 output tokens**—never relying on uncalibrated LLM self-grading. Re-runs after every clause lock to prove residual risk dropped.
5. **Diplomatic Counter-Offer Voice Co-Pilot (`gemini-helium` + `gemini-3.8-flash-lite-tts`):** Directly inside any redline intercept, choose a commercial stance (*Protect Margin*, *Split Cost 50/50*, or *Inclusive Upgrade*) to draft a culturally appropriate, face-saving reply in the counterparty's language, hear it voiced immediately, and lock the revised bilingual clause with one click.
6. **Tamper-Evident Bilateral Contract Addendum (Web Crypto `SHA-256`):** Export a printable bilingual contract addendum (Markdown or Print/PDF) complete with a client-computed cryptographic `SHA-256` verification seal, peak-to-residual risk reduction, financial exposure protected, and Spoken-vs-Document conflict resolution log—with optional Google Sign-In to archive to Firestore.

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
    layout.tsx                       Editorial typography (Fraunces, Instrument Sans, JetBrains Mono)
    icon.svg                         Bespoke Braun-inspired acoustic mark
    api/
      translate/token/route.ts       Ephemeral auth token minting for gemini-4-live-translate
      accord/ingest-document/route.ts Multimodal PDF/image/text commercial clause indexing
      accord/process-turn/route.ts   gemini-helium compiler + gemini-decision-2 audit + grounded exposure + TTS
      accord/counter-offer/route.ts  Diplomatic counter-offer generator + voice synthesis
      accord/resolve/route.ts        Bilingual guard resolution + runtime risk & exposure re-verification
      rooms/[roomId]/route.ts        Two-device SSE room synchronization
      health/route.ts                Runtime readiness and active model check
  components/
    AccordStage.tsx                  Swiss Broadsheet negotiation table, document drawer & acoustic console
    AcousticRibbon.tsx               60 FPS HTML5 Canvas calligraphic oscilloscope
    DisputeGuardCard.tsx             Redline intercept: Document diff, exposure breakdown & voice co-pilot
    AccordMemoModal.tsx              Tamper-evident SHA-256 bilingual contract addendum & archive export
    InviteRoomModal.tsx              Two-device room invite dialog
  lib/
    gemini.ts                        Typed @google/genai SDK client (v1beta)
    live-translate-client.ts         Browser WebSocket + Web Audio ring-buffer player
    firebase.ts                      Firebase Auth + Firestore Enterprise client
    scenarios.ts                     Three cross-border negotiation dossiers with attached commercial docs
    room-store.ts                    Ephemeral SSE room fan-out store
    types.ts                         Shared TypeScript domain types
```

## License

MIT
