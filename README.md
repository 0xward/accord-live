# AccordLive

**Speak your language. Hear their voice. Catch every hidden ambiguity and contract contradiction before you shake on it.**

- **Live Web App:** [https://accord-live.vercel.app](https://accord-live.vercel.app/)
- **Event:** Google DeepMind × Cerebral Valley — *Build the Future with the Gemini API Hackathon* (Dec 31, 2026 – Jan 10, 2027)

---

## Problem Solved

Millions of cross-border craft exporters, independent studios, freelancers, and local workshops negotiate high-stakes commercial orders across languages every day. Standard translation tools fail in real commercial negotiations because they flatten legally binding nuances:

- Turning *"siap kirim 2 minggu (FOB Semarang)"* into *"delivered to Los Angeles in 2 weeks"*.
- Letting a buyer verbally assume *"air freight, 10% Japan import tax, and free post-carving motif tweaks are included"* while the written Export Spec explicitly excludes them.
- Leaving custom-order deposit forfeiture, EU VAT, or revision limits unspoken until timber is already cut and money is lost.

## Who It Helps

- **Indonesian & global SME craft exporters and workshops** (e.g., Jepara teak workshops and Ubud heritage carvers negotiating wholesale orders with buyers in Los Angeles, Tokyo, and Paris)
- **Cross-border design studios, freelancers, and engineering agencies**
- **Property hosts, merchants, and international buyers** who need real-time spoken translation tied directly to binding written terms

---

## How It Works — 5-Model Gemini Pipeline

AccordLive orchestrates **five specialized current Gemini models** inside a Hybrid *Gallery-to-Table* negotiation studio (high-contrast charcoal craft stage paired with an archival cotton-paper living bilateral contract sheet):

```text
[Live Mic 16kHz PCM] ───► gemini-4-live-translate (BidiGenerateContent + Ephemeral Token)
                             ├─ Real-time voice-replicated audio (24kHz PCM)
                             └─ Live input + output transcripts
                                         │
[PDF / Photo / Quote] ──► gemini-helium (Multimodal Document Indexing)
                             └─ Extracts numbered clauses (§1–§8) + declared deal value
                                         │
           ┌─────────────────────────────┼─────────────────────────────┐
           ▼                             ▼                             ▼
  STAGE 1 · ~1.5–4.5s           STAGE 2 · ~0.2s              ASYNC ENRICHMENT (Non-Blocking)
  gemini-3.5-flash-lite         gemini-decision-2            POST /api/accord/enrich
  (thinking_level: "minimal")   (Decisions API, 0 out tok)   ├─ gemini-helium + Google Search
  • Bilingual clause compiler   • 5 calibrated noul signals  │  (with fast Flash-Lite fallback)
  • Spoken-vs-Document diff     • 1 primary_hazard choice    │  → USD $ AT RISK breakdown
    citing exact § section      • 1 deal_readiness score     └─ gemini-3.8-flash-lite-tts
  • Diplomatic counter-offers   • Weighted Drift Risk %         → Translated turn voice audio
           └─────────────────────────────┼─────────────────────────────┘
                                         ▼
           [Living Bilingual Accord Table + Vermilion Redline Intercept]
           Resolve or voice counter-offer ─► Re-verify Drift Risk drop ─► Seal SHA-256 Ticket
```

### Gemini Model Allocation

| Model | API Surface | Role in AccordLive |
| --- | --- | --- |
| `gemini-4-live-translate` | `BidiGenerateContent` (`v1beta` ephemeral tokens) | Real-time voice-replicated spoken translation (`ID ⇄ EN / JA / FR / ES / ZH / AR / DE / KO`) |
| `gemini-3.5-flash-lite` | Interactions API (`thinking_level: "minimal"`) | Sub-5s bilingual clause compiler, Spoken-vs-Document contradiction detection, & diplomatic counter-offer drafting |
| `gemini-decision-2` | Decisions API (`v1beta`, `0` output tokens) | ~200ms calibrated probability scoring across 7 commercial dispute criteria |
| `gemini-helium` | Interactions API + `google_search` tool | Multimodal PDF/photo quote ingestion & live landed-cost/freight financial exposure grounding |
| `gemini-3.8-flash-lite-tts` | Interactions API (`audio/wav`) | Natural translated playback for sample turns, typed turns, and diplomatic counter-offers |

---

## How Calibrated `Drift Risk` Is Measured

Instead of asking a text LLM to guess an arbitrary risk score, AccordLive calls **`gemini-decision-2`** via the **Decisions API** (`0` output tokens) on the full negotiation state (attached Reference Document + bilingual transcript + current `proposed` / `disputed` / `locked` clauses) to evaluate **7 independent criteria in one pass**:

1. **5 Calibrated Probability Signals (`type: "noul"`, range `[0, 1]`):**
   - `semantic_drift` — *Translation / Obligation Drift* (meaning gap between what one side committed to and what the other assumes)
   - `document_contradiction` — *Spoken vs. Document Conflict* (spoken claim contradicts a written `§` clause)
   - `delivery_incoterm_risk` — *Delivery & Liability Ambiguity* (FOB/CIF/DDP, customs, dispatch vs. arrival)
   - `payment_refund_risk` — *Payment, Currency & Refund Trap* (deposit forfeiture, FX risk, cancellation terms)
   - `hidden_cost_scope_trap` — *Unspoken Cost / Scope / IP Trap* (revision caps, import VAT/tax, extra charges)
2. **1 Urgent Hazard Classifier (`type: "choice"`):** `primary_hazard` (`document_conflict`, `delivery_logistics`, `payment_deposit`, `scope_ip_extras`, or `none_clear`).
3. **1 Deal Readiness Rubric (`type: "score"`, `0`–`4`):** `deal_readiness` measuring how safe it is for both sides to lock the accord right now.

The headline **Drift Risk %** combines these calibrated outputs as:

```text
Drift Risk = 0.55 × max(P_signals) + 0.25 × avg(top_2_P_signals) + 0.20 × (1 − deal_readiness / 4)
```

Whenever either side resolves a redline or locks a counter-offer (`POST /api/accord/resolve`), `gemini-decision-2` immediately re-audits the updated `LOCKED` clauses—proving the calibrated risk drop (e.g., `98% → <15%`) and converting `$ AT RISK` into `$ PROTECTED ✓`.

---

## Key Features

1. **Indonesian Craft Export Gallery + Blank Bilateral Table:** Start immediately with 3 studio-photographed cross-border dossiers (`LOT #JPR-2704` Jepara → Los Angeles, `LOT #JPR-2719` Jepara → Tokyo, `LOT #UBD-2706` Ubud → Paris) or click **+ New Blank Bilateral Table** and upload your own product photo and PDF/image quote.
2. **Real-Time Voice-Replicated Translation (`gemini-4-live-translate`):** Browser `AudioWorklet` captures 16 kHz mono PCM and streams via short-lived server-minted tokens (`POST /api/translate/token`), playing back 24 kHz translated audio preserving the speaker's voice.
3. **Multimodal Spoken-vs-Document Contradiction Guard:** Every spoken turn is cross-checked against the attached quote or spec; conflicts trigger a source-cited vermilion redline showing exact `Written Document (§Section)` vs. `Spoken Claim`.
4. **Non-Blocking Financial Exposure & Voice Enrichment (`POST /api/accord/enrich`):** Core clauses and calibrated Drift Risk render in ~2–5 seconds while USD landed-cost exposure (`$ AT RISK`) and translated TTS audio stream in smoothly without blocking the negotiation.
5. **Diplomatic Counter-Offer Voice Co-Pilot:** Inside any redline intercept, select *Protect Margin*, *Split Cost 50/50*, or *Inclusive Upgrade* to generate a culturally fluent reply in the buyer's language, play it aloud, and lock the updated bilingual clause in one click.
6. **Tamper-Evident Perforated Workshop Ticket (`SHA-256`):** Export a printable bilateral addendum (Markdown or Print/PDF) sealed with a Web Crypto `SHA-256` digest, peak-to-residual risk reduction, and `$ PROTECTED` summary—plus optional Google Sign-In archival to Firestore.

---

## Local Development

```bash
npm install
cp .env.example .env.local
# Set GEMINI_API_KEY in .env.local (Google AI Studio Free Tier supports all 5 models)
npm run dev
```

Open `http://localhost:8080`.

### Production Build & Typecheck

```bash
npm run typecheck
npm run build
npm start
```

---

## Architecture Overview

```text
public/
  audio-capture-worklet.js             16kHz PCM AudioWorklet resampler + RMS meter
  crafts/                              Original studio photography for Indonesian craft export lots
    jepara-dining-chairs.jpg           LOT #JPR-2704 (Jepara → Los Angeles)
    jepara-teak-relief.jpg             LOT #JPR-2719 (Jepara → Tokyo)
    ubud-carved-doors.jpg              LOT #UBD-2706 (Ubud → Paris)
src/
  app/
    page.tsx                           Zero-login entry rendering AccordStage
    layout.tsx                         Editorial typography (Fraunces, Instrument Sans, JetBrains Mono)
    icon.svg                           Bespoke Braun-inspired acoustic mark
    api/
      translate/token/route.ts         Ephemeral auth token minting for gemini-4-live-translate
      accord/ingest-document/route.ts  Multimodal PDF/image/text commercial clause indexing (gemini-helium)
      accord/process-turn/route.ts     Fast compiler (gemini-3.5-flash-lite) + calibrated audit (gemini-decision-2)
      accord/enrich/route.ts           Non-blocking USD financial exposure grounding + TTS audio synthesis
      accord/counter-offer/route.ts    Diplomatic counter-offer generator (3 stances) + TTS playback
      accord/resolve/route.ts          Clause lock + runtime Drift Risk & exposure re-verification
      rooms/[roomId]/route.ts          Two-device SSE room synchronization
      health/route.ts                  Runtime readiness and active 5-model check
  components/
    AccordStage.tsx                    Hybrid dark craft gallery + archival cotton-paper bilateral table
    AcousticRibbon.tsx                 60 FPS HTML5 Canvas calligraphic oscilloscope
    DisputeGuardCard.tsx               Redline intercept: Document diff, USD exposure & voice co-pilot
    HowItWorksModal.tsx                Editorial Quick Guide & calibrated Drift Risk / pipeline modal
    AccordMemoModal.tsx                Perforated SHA-256 export seal ticket, Markdown/PDF & Firestore archive
    InviteRoomModal.tsx                Two-device live room invite dialog
  lib/
    gemini.ts                          Typed @google/genai SDK client (v1 & v1beta)
    live-translate-client.ts           Browser WebSocket + Web Audio ring-buffer player
    rate-limit.ts                      Public demo IP + global daily quota protection
    firebase.ts                        Firebase Auth + Firestore Enterprise client
    scenarios.ts                       Three Indonesian woodcraft export dossiers with Pro-Forma specs
    room-store.ts                      Ephemeral SSE room fan-out store
    types.ts                           Shared TypeScript domain types
```

## License

MIT
