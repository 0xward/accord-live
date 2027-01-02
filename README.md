# AccordLive

[![CI](https://github.com/0xward/accord-live/actions/workflows/ci.yml/badge.svg)](https://github.com/0xward/accord-live/actions/workflows/ci.yml)

**Speak your language. Hear their voice. Catch every hidden ambiguity and contract contradiction before you shake on it.**

- **Live Demo:** [https://accord-live.vercel.app](https://accord-live.vercel.app/)
- **Demo Video (01:50):** [Watch on YouTube](https://youtu.be/Hc_llimHtwI)
- **Hackathon:** Google DeepMind × Cerebral Valley — *Build the Future with the Gemini API* (Dec 31, 2026 – Jan 10, 2027)

[![Watch AccordLive Official Demo Video (01:50)](docs/screenshots/00-demo-video-cover.jpg)](https://youtu.be/Hc_llimHtwI)

*Click the video card above to watch the 01:50 official hackathon walkthrough on YouTube.*

![AccordLive Craft Export Gallery and Braun Acoustic Console](docs/screenshots/01-craft-gallery-stage.png)

---

## The Problem

**Field-Grounded Wedge — Indonesian Woodcraft Exports:** Indonesia's wood furniture and heritage craft industry (anchored in family-run workshops across **Jepara** and **Ubud**) exports billions of dollars annually, yet most workshops negotiate high-stakes wholesale orders over voice calls and messaging apps without in-house legal counsel or bilingual trade interpreters. Standard translation tools flatten legally binding commercial nuances—wiping out 20–35% of an exporter's gross margin before timber is even crated:

- Turning *"siap kirim 2 minggu (FOB Semarang)"* into *"delivered to Los Angeles in 2 weeks"*.
- Letting a buyer verbally assume *"express air freight, 10% Japan import consumption tax, and free post-carving motif tweaks are included"* while the written Export Spec explicitly excludes them.
- Leaving custom-millwork deposit forfeiture, EU VAT, or revision caps unspoken until kiln-dried timber is already cut.

**Global Scale:** This exact spoken-vs-written liability gap repeats across trillions of dollars in cross-border B2B SME trade—from textile factories in Vietnam and coffee cooperatives in Latin America to architectural studios in Europe and freelance agencies worldwide. AccordLive ships with three field-grounded Indonesian export dossiers *and* a **Blank Bilateral Table** supporting **10 languages** (`ID`, `EN`, `JA`, `ES`, `FR`, `ZH`, `KO`, `DE`, `VI`, `TH`) and arbitrary uploaded PDF/photo commercial quotes.

## Who It Helps

- **SME exporters & craft workshops** (starting with Indonesian teak and carving ateliers in Jepara & Ubud negotiating directly with buyers in the US, Japan, and Europe)
- **Global cross-border manufacturers, trading houses, and sourcing agents** working across 10 languages with written pro-forma quotes or Incoterms specs
- **Independent studios, freelancers, and international buyers** who need live spoken translation bound directly to written commercial clauses

---

## Core Technical Breakthroughs

1. **Zero-Arbitrary-Guess Calibrated Risk (`gemini-decision-2`, 0 Output Tokens, ~200 ms):**
   Instead of asking a generative text LLM to guess an arbitrary risk percentage, AccordLive calls the Gemini **Decisions API** (`v1beta`) to score **7 independent criteria** (`5` calibrated `noul` probabilities + `1` `primary_hazard` choice + `1` `deal_readiness` rubric) in a single ~200 ms pass.
2. **9× Faster Non-Blocking Two-Phase Turn Pipeline (>45s Timeout → ~4.8s Live):**
   Early prototypes blocking on reasoning tokens + Google Search + TTS hit >45s timeouts on complex bilingual turns with attached contracts. AccordLive splits execution into a **~2–5s core path** (`gemini-3.5-flash-lite` with `thinking_level: "minimal"` → `gemini-decision-2`) plus a non-blocking background **`POST /api/accord/enrich`** stream for USD landed-cost exposure grounding and `gemini-3.8-flash-lite-tts` playback.
3. **Multimodal Spoken-vs-Document Contradiction Proof (`§Section` Diffing):**
   Uploaded PDFs, contract photos, or preset Pro-Forma quotes are indexed by `gemini-helium` into numbered binding clauses (`§1–§8`). Every spoken turn is cross-checked in real time; contradictions trigger a source-cited vermilion redline showing exact `Written Document (§Section)` vs. `Spoken Claim` side by side.
4. **Tamper-Evident Bilateral Addendum (`Web Crypto SHA-256`):**
   Resolved accords seal into a perforated workshop export ticket with a client-computed `SHA-256` digest, peak-to-residual Drift Risk audit, cumulative `$ PROTECTED ✓` total, Markdown/Print PDF export, and optional Google Sign-In archival to Firestore.

---

## System Architecture

```mermaid
flowchart TB
    subgraph INPUT["Live Multimodal Inputs"]
        MIC["Live Mic 16kHz PCM<br/>(AudioWorklet)"]
        DOC["Uploaded PDF / Photo / TXT<br/>(Pro-Forma Quote or Spec)"]
    end

    MIC -->|"Ephemeral Token"| LIVE["gemini-4-live-translate<br/>BidiGenerateContent (24kHz Voice)"]
    DOC -->|"POST /api/accord/ingest-document"| INGEST["gemini-helium<br/>Multimodal Clause Indexer (§1–§8)"]

    LIVE -->|"Transcript + Turn"| S1
    INGEST -->|"Indexed Reference Clauses"| S1

    subgraph CORE["Fast Core Turn Pipeline (~2–5s · POST /api/accord/process-turn)"]
        S1["Stage 1: Bilingual Clause Compiler<br/>gemini-3.5-flash-lite (minimal thinking)<br/>Extracts clauses & §Section diffs"]
        S2["Stage 2: Calibrated Misunderstanding Guard<br/>gemini-decision-2 (Decisions API · 0 out tok · ~200ms)<br/>5 noul signals + primary_hazard + deal_readiness"]
        S1 --> S2
    end

    subgraph ASYNC["Non-Blocking Enrichment (POST /api/accord/enrich)"]
        EXP["USD Landed-Cost Exposure<br/>gemini-helium + Google Search<br/>(Flash-Lite fast fallback)"]
        TTS["Translated Voice Playback<br/>gemini-3.8-flash-lite-tts (WAV)"]
    end

    S2 -->|"Instant UI Render"| TABLE["Living Bilingual Accord Table<br/>+ Vermilion Dispute Guard Redline"]
    S2 -.->|"Background fetch"| EXP
    S2 -.->|"Background fetch"| TTS
    EXP -.->|"$ AT RISK"| TABLE
    TTS -.->|"Audio Playback"| TABLE

    TABLE -->|"Resolve / Diplomatic Counter-Offer"| RESOLVE["POST /api/accord/resolve<br/>Lock Both Languages & Re-Audit Drift Risk"]
    RESOLVE --> SEAL["Verified SHA-256 Export Ticket<br/>Markdown / PDF / Firestore Archive"]
```

### Gemini Model Allocation

| Model | API Surface | Role in AccordLive |
| --- | --- | --- |
| `gemini-4-live-translate` | `BidiGenerateContent` (`v1beta` ephemeral tokens) | Real-time voice-replicated spoken translation (`ID / EN / JA / ES / FR / ZH / KO / DE / VI / TH`) |
| `gemini-3.5-flash-lite` | Interactions API (`thinking_level: "minimal"`) | Sub-5s bilingual clause compiler, Spoken-vs-Document `§Section` diffing, & 3-stance counter-offer drafting |
| `gemini-decision-2` | Decisions API (`v1beta`, `0` output tokens) | ~200 ms calibrated probability scoring across 7 commercial dispute criteria |
| `gemini-helium` | Interactions API + `google_search` tool | Multimodal PDF/photo quote ingestion & live USD landed-cost financial exposure grounding |
| `gemini-3.8-flash-lite-tts` | Interactions API (`v1beta`, `audio/wav`) | Natural translated voice synthesis for Spoken Record `Replay Voice` and diplomatic counter-offers |

---

## Example Walkthrough — `LOT #JPR-2719` (Jepara → Tokyo)

1. **Setup:** Select `LOT #JPR-2719` (*Jepara Carved Relief Panels Export*, **Hendra Kusuma** in Indonesian ↔ **Kenji Takahashi** in Japanese). The pre-attached `Export-Spec-JPR-TKY-19.pdf` declares **USD 11,400**, **FOB Semarang ocean LCL freight** (`Spec §3`, excluding air freight & 10% Japan import tax), and **1 pre-carving chalk sketch** (`Spec §2`, post-carving tweaks billed at USD 320/panel).
2. **Turn 1 & Turn 2 Clash:** Hendra quotes USD 11,400 + SVLK legality in Indonesian. Kenji replies in Japanese assuming express air freight, 10% Japanese consumption tax included, and free post-carving bird-motif adjustments.
3. **Instant Vermilion Redline Intercept & `$ AT RISK`:** AccordLive compiles both languages in ~5s, flags **`Spec §3`** with verbatim written-vs-spoken proof, raises calibrated **Drift Risk to 96–98%**, prices **`$2,820 AT RISK` (24.7% of the $11,400 order)** with an auto-expanded itemized breakdown, and populates the right-hand **Spoken Record** with side-coded turn cards, `Replay Voice` audio, and clickable **`Triggered §01 Redline · Inspect`** jump links.

![AccordLive Spoken-vs-Document Redline Intercept and Financial Exposure](docs/screenshots/02-redline-dispute-guard.png)

4. **Diplomatic Counter-Offer, Clause Lock & `SHA-256` Seal:** Either side selects a binding bilingual resolution (or generates a face-saving voiced reply via *Protect Margin*, *Split 50/50*, or *Inclusive Upgrade*), locks all clauses in Indonesian and Japanese, drops calibrated **Drift Risk from 98% down to ~10% (`↓ from 98% peak`)**, converts `$ AT RISK` into **`$ PROTECTED ✓`**, and seals a tamper-evident **SHA-256** export ticket.

![AccordLive Verified SHA-256 Bilingual Export Seal Ticket](docs/screenshots/03-sha256-export-ticket.png)

---

## How Calibrated `Drift Risk` Is Measured

On every turn and every clause lock, `gemini-decision-2` audits the attached Reference Document, bilingual transcript, and authoritative `LOCKED` / `RESOLVED` clause state across **7 criteria**:

- **5 Calibrated Probability Signals (`type: "noul"`, range `[0, 1]`):**
  1. `semantic_drift` — *Translation / Obligation Drift*
  2. `document_contradiction` — *Spoken vs. Document Conflict*
  3. `delivery_incoterm_risk` — *Delivery & Liability Ambiguity*
  4. `payment_refund_risk` — *Payment, Currency & Refund Trap*
  5. `hidden_cost_scope_trap` — *Unspoken Cost / Scope / IP Trap*
- **1 Urgent Hazard Classifier (`type: "choice"`):** `primary_hazard` (`document_conflict`, `delivery_logistics`, `payment_deposit`, `scope_ip_extras`, `none_clear`).
- **1 Deal Readiness Rubric (`type: "score"`, `0`–`4`):** `deal_readiness`.

The headline **Drift Risk %** is computed directly from those calibrated outputs (clamped to `[2%, 99%]`):

$$\text{Drift Risk} = 0.55 \times P_{\max} + 0.25 \times \overline{P}_{\text{top 2}} + 0.20 \times \left(1 - \frac{\text{Readiness}}{4}\right)$$

---

## API Reference

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/translate/token` | `POST` | Mints short-lived ephemeral `BidiGenerateContent` auth token for `gemini-4-live-translate` |
| `/api/accord/ingest-document` | `POST` | Indexes uploaded PDF, image, or TXT commercial documents via `gemini-helium` |
| `/api/accord/process-turn` | `POST` | Fast turn compilation (`gemini-3.5-flash-lite`) + calibrated 7-criteria audit (`gemini-decision-2`) |
| `/api/accord/enrich` | `POST` | Non-blocking USD landed-cost exposure calculation + translated `audio/wav` TTS synthesis |
| `/api/accord/counter-offer` | `POST` | Generates culturally fluent 3-stance diplomatic counter-offers + voiced playback |
| `/api/accord/resolve` | `POST` | Locks resolved bilingual clauses and re-audits residual Drift Risk & exposure |
| `/api/rooms/[roomId]` | `GET` / `POST` | Zero-login two-device Server-Sent Events (SSE) live negotiation table sync |
| `/api/health` | `GET` | Runtime readiness & active 5-model configuration status |

---

## Local Development

```bash
npm install
cp .env.example .env.local
# Add GEMINI_API_KEY in .env.local (Google AI Studio Free Tier supports all 5 models)
npm run dev
```

Open `http://localhost:8080`.

### Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (server) | Google AI Studio Gemini API key (`AQ.` Authorization Key or legacy `AIza`; visitors can also supply their own key via UI header if unset) |
| `RATE_LIMIT_PER_MINUTE` | No | Per-IP minute limit protecting shared demo key (default `18`) |
| `RATE_LIMIT_PER_DAY` | No | Per-IP daily limit protecting shared demo key (default `120`) |
| `RATE_LIMIT_GLOBAL_PER_DAY` | No | Global daily cap protecting shared demo key (default `1000`) |

### Testing, Security Audit & Production Build

```bash
npm test              # Node 22 unit test suite (calibration, SHA-256 tamper check, dossiers, room sync)
npm run typecheck     # Strict TypeScript check
npm run lint:rules    # Firebase Firestore security rules static audit
npm run build         # Next.js production build
npm start
```

---

## Security, Responsible AI & Public Demo Safeguards

- **Human-in-the-Loop Confirmation Aid:** AccordLive surfaces hidden cross-language ambiguities, written-vs-spoken conflicts, and financial exposure estimates for **human review and explicit bilateral confirmation**. It is a commercial confirmation aid, not autonomous legal execution or formal legal counsel.
- **Zero Client Key Exposure:** `GEMINI_API_KEY` stays strictly server-side; live browser audio connects via single-use, 20-minute constrained ephemeral tokens from `/api/translate/token`.
- **Abuse & Quota Protection:** `src/lib/rate-limit.ts` enforces per-IP minute/daily caps and a global daily cap on shared-key traffic, while allowing Bring-Your-Own-Key (`x-gemini-api-key`) requests to bypass shared quotas.
- **Scoped Firestore Archival:** Optional Google Sign-In archival enforces strict per-user `request.auth.uid == resource.data.userId` ownership rules in `firestore.rules` (audited automatically on every push in `.github/workflows/ci.yml`).

---

## Repository Structure

```text
.github/workflows/ci.yml               GitHub Actions CI (unit tests, typecheck, rules audit, build)
docs/screenshots/                      Live 1440px UI screenshots used in documentation
tests/accord.test.ts                   Node 22 unit tests (Drift Risk math, SHA-256 seal, dossiers, sync)
public/
  audio-capture-worklet.js             16kHz PCM AudioWorklet resampler + RMS meter
  crafts/                              Authentic roadside Indonesian woodcraft workshop photography
src/
  app/
    page.tsx                           Zero-login entry rendering AccordStage
    layout.tsx                         Editorial typography (Fraunces, Instrument Sans, JetBrains Mono)
    api/                               Next.js Route Handlers (translate, accord, rooms, health)
  components/
    AccordLogo.tsx                     Custom Bilateral Seal / Acoustic Bridge SVG logomark
    AccordStage.tsx                    Hybrid dark craft gallery + archival cotton-paper bilateral table
    AcousticRibbon.tsx                 60 FPS HTML5 Canvas calligraphic oscilloscope
    CraftLightboxModal.tsx             Click-to-zoom craft inspection lightbox (100%–275%) with Close button
    DisputeGuardCard.tsx               Redline intercept: Document diff, USD exposure & voice co-pilot
    DriftRiskDial.tsx                  Animated cubic ease-out calibrated Drift Risk dial & severity bar
    HowItWorksModal.tsx                Editorial Quick Guide & calibrated Drift Risk / pipeline modal
    AccordMemoModal.tsx                Printable SHA-256 addendum, signature block, Markdown/PDF & archive
    InviteRoomModal.tsx                Two-device & two-tab live room invite dialog with room rotation
    LanguageFlag.tsx                   Inline flat SVG flags for all 10 supported languages
    SpokenRecordPanel.tsx              Side-coded spoken dialogue cards with Replay Voice & clause jump links
  lib/
    addendum.ts                        Canonical SHA-256 seal, Markdown addendum & signature builder
    calibration.ts                     Pure deterministic Drift Risk weighted calibration engine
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
