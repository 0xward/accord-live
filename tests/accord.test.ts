import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  buildBilingualMarkdown,
  buildCanonicalSealPayload,
  computeSha256Seal,
  CONFIRMATION_AID_NOTICE,
  formatMoney,
} from "../src/lib/addendum.ts";
import { computeCalibratedDriftRisk } from "../src/lib/calibration.ts";
import {
  isTransientGeminiError,
  sanitizeClientError,
  withTransientRetry,
} from "../src/lib/retry.ts";
import { getRoomSnapshot, subscribeToRoom, upsertRoomSnapshot } from "../src/lib/room-store.ts";
import { getScenarioById, NEGOTIATION_SCENARIOS } from "../src/lib/scenarios.ts";
import type { BilingualTerm, RoomSnapshot } from "../src/lib/types.ts";

describe("Calibrated Drift Risk Engine (calibration.ts)", () => {
  it("computes high calibrated risk (~97-99%) when Spoken-vs-Document conflicts spike", () => {
    const res = computeCalibratedDriftRisk(
      [
        { probability: 0.96 },
        { probability: 0.98 },
        { probability: 0.92 },
        { probability: 0.45 },
        { probability: 0.88 },
      ],
      0.1,
    );
    assert.ok(res.overallRisk >= 0.95 && res.overallRisk <= 0.99);
    assert.equal(res.readinessLabel, "Critical Dispute Risk");
    assert.equal(res.readinessScore, 1.1);
  });

  it("drops Drift Risk sharply (<10%) and marks Verified Safe to Lock once resolved", () => {
    const res = computeCalibratedDriftRisk(
      [
        { probability: 0.01 },
        { probability: 0.0 },
        { probability: 0.03 },
        { probability: 0.05 },
        { probability: 0.02 },
      ],
      3.86,
    );
    assert.ok(res.overallRisk >= 0.02 && res.overallRisk <= 0.1);
    assert.equal(res.readinessLabel, "Verified Safe to Lock");
    assert.equal(res.readinessScore, 4.86);
  });

  it("clamps out-of-range probabilities and readiness scores safely", () => {
    const low = computeCalibratedDriftRisk([{ probability: -0.5 }], 99);
    assert.equal(low.overallRisk, 0.02);
    assert.equal(low.readinessScore, 5);
    assert.equal(low.readinessLabel, "Verified Safe to Lock");

    const high = computeCalibratedDriftRisk([{ probability: 1.8 }, { probability: 1.5 }], -4);
    assert.equal(high.overallRisk, 0.99);
    assert.equal(high.readinessScore, 1);
    assert.equal(high.readinessLabel, "Critical Dispute Risk");
  });
});

describe("Tamper-Evident Bilateral Addendum & SHA-256 Seal (addendum.ts)", () => {
  const sampleTerms: BilingualTerm[] = [
    {
      id: "shipping-incoterm",
      category: "delivery",
      titleA: "Metode Pengiriman",
      titleB: "配送条件",
      valueA: "FOB Semarang kapal laut (Spec §3)",
      valueB: "スマランFOB海上輸送（Spec §3）",
      status: "locked",
      sourceUtteranceId: "utt-2",
      originalQuote: "航空便で直接納品",
      translatedQuote: "kargo udara langsung",
      guard: {
        id: "guard-shipping",
        headlineA: "Konflik Incoterm",
        headlineB: "Incoterm Conflict",
        whyA: "Kargo udara tidak termasuk",
        whyB: "Air freight excluded in Spec §3",
        riskProbability: 0.98,
        confidence: 0.98,
        category: "delivery",
        resolvedOptionId: "opt-a",
        resolvedAt: "2027-01-01T00:05:00.000Z",
        documentContradiction: {
          documentName: "Export-Spec-JPR-TKY-19.pdf",
          section: "Spec §3",
          documentExcerpt: "Quoted FOB Semarang for ocean LCL container.",
          spokenClaim: "Express air freight and 10% tax included",
          conflictSummary: "Spoken air freight contradicts FOB sea spec.",
        },
        options: [
          {
            id: "opt-a",
            labelA: "FOB Semarang",
            labelB: "FOB Semarang",
            bindingDetailA: "FOB Semarang kapal laut",
            bindingDetailB: "スマランFOB海上輸送",
          },
        ],
      },
    },
  ];

  it("generates a deterministic 64-char SHA-256 seal and detects single-character tampering", async () => {
    const basePayload = buildCanonicalSealPayload({
      title: "Jepara Carved Relief Panels Export",
      lotCode: "LOT #JPR-2719",
      partyAName: "Hendra Kusuma",
      partyBName: "Kenji Takahashi",
      partyALangLabel: "Indonesian",
      partyBLangLabel: "Japanese",
      referenceDocument: NEGOTIATION_SCENARIOS[1].referenceDocument,
      peakRisk: 0.97,
      residualRisk: 0.09,
      protectedAmount: 3820,
      terms: sampleTerms,
    });

    const stamp = "2027-01-01T02:16:01.000Z";
    const seal1 = await computeSha256Seal(basePayload, stamp);
    const seal2 = await computeSha256Seal(basePayload, stamp);
    assert.match(seal1, /^[0-9a-f]{64}$/);
    assert.equal(seal1, seal2);

    // Tamper 1 dollar in protectedAmount and prove digest changes completely
    const tamperedPayload = basePayload.replace("3820", "3821");
    const tamperedSeal = await computeSha256Seal(tamperedPayload, stamp);
    assert.notEqual(seal1, tamperedSeal);
  });

  it("renders bilingual clauses, conflict log, signature block, and confirmation-aid notice", () => {
    const md = buildBilingualMarkdown({
      title: "Jepara Carved Relief Panels Export",
      lotCode: "LOT #JPR-2719",
      origin: "Jepara, Central Java → Tokyo",
      partyAName: "Hendra Kusuma",
      partyBName: "Kenji Takahashi",
      partyALangLabel: "Indonesian",
      partyBLangLabel: "Japanese",
      referenceDocument: NEGOTIATION_SCENARIOS[1].referenceDocument,
      terms: sampleTerms,
      peakRisk: 0.97,
      residualRisk: 0.09,
      protectedAmount: 3820,
      currency: "USD",
      sha256Seal: "a".repeat(64),
      sealedAt: "2027-01-01T02:16:01.000Z",
    });

    assert.ok(md.includes("LOT #JPR-2719"));
    assert.ok(md.includes("97% peak → 9% residual"));
    assert.ok(md.includes("$3,820"));
    assert.ok(md.includes("Spoken-vs-Document Conflict Resolution Log"));
    assert.ok(md.includes("Export-Spec-JPR-TKY-19.pdf (Spec §3)"));
    assert.ok(md.includes("Bilateral Confirmation Signatures"));
    assert.ok(md.includes(CONFIRMATION_AID_NOTICE));
    assert.equal(formatMoney(11400, "USD"), "$11,400");
  });
});

describe("Indonesian Woodcraft Export Dossiers (scenarios.ts)", () => {
  it("provides 3 complete lots with valid local workshop photography and reference clauses", () => {
    assert.equal(NEGOTIATION_SCENARIOS.length, 3);
    for (const sc of NEGOTIATION_SCENARIOS) {
      assert.ok(sc.lotCode.startsWith("LOT #"));
      assert.equal(sc.turns.length, 3);
      assert.ok(sc.referenceDocument.clauses.length >= 2);
      assert.ok(sc.referenceDocument.declaredDealValue > 0);
      const localPath = path.join(process.cwd(), "public", sc.imageUrl.replace(/^\//, ""));
      assert.ok(existsSync(localPath), `Missing craft photo on disk: ${localPath}`);
    }
    assert.equal(getScenarioById("nonexistent-id").id, NEGOTIATION_SCENARIOS[0].id);
  });
});

describe("Two-Device Live Room Sync Store (room-store.ts)", () => {
  it("stores snapshots, notifies subscribers live, and cleans up on unsubscribe", () => {
    const received: RoomSnapshot[] = [];
    const unsub = subscribeToRoom("TEST99", (snap) => received.push(snap));

    const snap: RoomSnapshot = {
      roomId: "TEST99",
      title: "Jepara Teak Dining Chairs Export",
      partyALang: "id",
      partyBLang: "en",
      partyAName: "Budi Santoso",
      partyBName: "Claire Vance",
      scenarioId: "jepara-teak-export",
      referenceDocument: null,
      utterances: [],
      terms: [],
      audit: null,
      exposure: null,
      peakRisk: 0,
      protectedAmount: 0,
      locked: false,
      updatedAt: "2027-01-01T00:00:00.000Z",
    };

    upsertRoomSnapshot(snap);
    assert.equal(received.length, 1);
    assert.equal(getRoomSnapshot("TEST99")?.title, snap.title);

    unsub();
    upsertRoomSnapshot({ ...snap, title: "Updated After Unsub" });
    assert.equal(received.length, 1);
    assert.equal(getRoomSnapshot("TEST99")?.title, "Updated After Unsub");
  });
});

describe("Single-Key Exponential Backoff & Error Sanitization (retry.ts)", () => {
  it("retries transient 429/503 spikes with exponential backoff and succeeds once recovered", async () => {
    const delays: number[] = [];
    let attempts = 0;

    const value = await withTransientRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw Object.assign(new Error("503 Service Unavailable"), { status: 503 });
        }
        return "recovered";
      },
      {
        maxRetries: 2,
        baseDelayMs: 500,
        sleepFn: async (ms) => {
          delays.push(ms);
        },
      },
    );

    assert.equal(value, "recovered");
    assert.equal(attempts, 3);
    assert.deepEqual(delays, [500, 1000]);
  });

  it("fails immediately without retrying non-transient 400/401 errors", async () => {
    assert.equal(isTransientGeminiError(new Error("400 Invalid argument")), false);
    assert.equal(isTransientGeminiError(Object.assign(new Error("401 Unauthorized"), { status: 401 })), false);
    assert.equal(isTransientGeminiError(new Error("429 RESOURCE_EXHAUSTED")), true);

    let attempts = 0;
    await assert.rejects(
      () =>
        withTransientRetry(
          async () => {
            attempts += 1;
            throw Object.assign(new Error("400 Bad Request"), { status: 400 });
          },
          { maxRetries: 2, baseDelayMs: 100, sleepFn: async () => {} },
        ),
      /400 Bad Request/,
    );
    assert.equal(attempts, 1);
  });

  it("redacts accidental AQ./AIza API keys and query params from client-facing error messages", () => {
    const fakeLegacyKey = `${"AIza"}SyDummyTestKey123456`;
    const fakeAuthKey = `${"AQ."}Ab8RN6DummyTokenValue987654`;
    const raw = new Error(
      `Upstream failed for https://generativelanguage.googleapis.com/v1beta?key=${fakeLegacyKey} with token ${fakeAuthKey}`,
    );
    const cleaned = sanitizeClientError(raw, "Fallback error");
    assert.ok(!cleaned.includes(fakeLegacyKey));
    assert.ok(!cleaned.includes(fakeAuthKey));
    assert.ok(cleaned.includes("[REDACTED]"));
    assert.ok(cleaned.includes("[REDACTED_KEY]"));
  });
});

