import type { NegotiationScenario } from "./types";

export const NEGOTIATION_SCENARIOS: NegotiationScenario[] = [
  {
    id: "jepara-teak-export",
    title: "Jepara Teak Furniture Export",
    subtitle: "Indonesia ↔ United States · Wholesale Craft Order",
    partyAName: "Budi Santoso",
    partyARole: "Workshop Owner, Jepara",
    partyALang: "id",
    partyBName: "Claire Vance",
    partyBRole: "Boutique Buyer, Los Angeles",
    partyBLang: "en",
    context:
      "Wholesale order of 40 handcrafted solid-teak dining chairs. Classic cross-border export traps: 'siap kirim' (ready to ship FOB) vs. door-to-door arrival (DDP), currency/deposit refund rules, and customs duties.",
    turns: [
      {
        side: "A",
        speakerName: "Budi Santoso",
        text: "Untuk 40 kursi jati solid finishing natural, harganya 185 dolar per unit. Barang siap kirim dua minggu setelah DP 40 persen masuk.",
        note: "Contains classic 'siap kirim 2 minggu' (ex-workshop dispatch vs buyer's arrival expectation) and unspecified deposit refundability.",
      },
      {
        side: "B",
        speakerName: "Claire Vance",
        text: "185 dollars per chair works for us, so 7,400 total. Having them delivered in two weeks is great because our showroom opens on the 20th. Does that include shipping and customs to Los Angeles?",
        note: "Buyer explicitly interprets 'siap kirim' as delivered to Los Angeles within 2 weeks and questions shipping/customs inclusion.",
      },
      {
        side: "A",
        speakerName: "Budi Santoso",
        text: "Oh bukan, harga itu FOB Pelabuhan Semarang, jadi ongkir laut dan bea cukai Amerika ditanggung pembeli. Kalau batal setelah kayu dipotong, DP tidak bisa kembali, tapi kalau ada cacat produksi saat tiba kami ganti unit baru.",
        note: "Clarifies FOB Semarang, non-refundable deposit after cutting begins, and defect replacement warranty.",
      },
    ],
  },
  {
    id: "tokyo-brand-sprint",
    title: "Tokyo Design Studio Retainer",
    subtitle: "Japan ↔ United States · Brand & Product Identity",
    partyAName: "Kenji Takahashi",
    partyARole: "Independent Designer, Tokyo",
    partyALang: "ja",
    partyBName: "Marcus Reid",
    partyBRole: "Startup Founder, San Francisco",
    partyBLang: "en",
    context:
      "Cross-border creative contract covering brand identity and web design. Classic traps: full source-file IP transfer vs. usage license, 'flexible revisions', and JPY vs. USD invoicing.",
    turns: [
      {
        side: "A",
        speakerName: "Kenji Takahashi",
        text: "ブランド設計とウェブデザイン一式で120万円です。修正は常識的な範囲で柔軟に対応します。納品は月末を予定しています。",
        note: "Quotes 1.2M JPY with 'flexible revisions within reason' (highly ambiguous) and month-end delivery without timezone/IP terms.",
      },
      {
        side: "B",
        speakerName: "Marcus Reid",
        text: "Around eight thousand dollars sounds fair. Just to confirm, we get full ownership of all Figma source files and unlimited revisions until launch, paid net-30 after launch, right?",
        note: "Converts loosely to USD, assumes full IP + unlimited revisions, and pushes payment to net-30 after launch.",
      },
      {
        side: "A",
        speakerName: "Kenji Takahashi",
        text: "無制限の修正は含まれません。修正は3ラウンドまでで、追加は1時間あたり1万5千円です。全額お支払い完了後にソースファイルの権利を譲渡します。着手金50パーセントは先払いでお願いします。",
        note: "Caps revisions at 3 rounds, gates IP transfer on full payment, and requires 50% upfront deposit.",
      },
    ],
  },
  {
    id: "bali-villa-lease",
    title: "Ubud Long-Stay Villa Agreement",
    subtitle: "Indonesia ↔ France · 6-Month Property Lease",
    partyAName: "Made Wijaya",
    partyARole: "Villa Host, Ubud",
    partyALang: "id",
    partyBName: "Camille Laurent",
    partyBRole: "Remote Architect, Paris",
    partyBLang: "fr",
    context:
      "Six-month residential villa rental. Classic traps: utility/pool maintenance inclusions, security deposit return window, and early departure notice.",
    turns: [
      {
        side: "A",
        speakerName: "Made Wijaya",
        text: "Sewa enam bulan total 120 juta rupiah dibayar di depan, sudah termasuk bersih-bersih kolam dan taman. Deposit keamanan 15 juta rupiah.",
        note: "Quotes 120M IDR upfront + 15M IDR deposit, leaving electricity, Wi-Fi, and early-exit penalties unspoken.",
      },
      {
        side: "B",
        speakerName: "Camille Laurent",
        text: "C'est parfait pour six mois tout compris. Si je dois rentrer à Paris plus tôt avec un mois de préavis, vous me remboursez les mois restants et la caution le jour du départ ?",
        note: "Assumes 'all-inclusive' (electricity included), refundable early exit with 1-month notice, and same-day deposit return.",
      },
      {
        side: "A",
        speakerName: "Made Wijaya",
        text: "Listrik token dibayar penyewa sesuai pemakaian. Kalau keluar lebih cepat, sewa yang sudah dibayar tidak bisa kembali, tapi deposit 15 juta dikembalikan maksimal tiga hari kerja setelah cek kondisi vila.",
        note: "Clarifies tenant pays prepaid electricity, no early-exit rent refund, and 3-business-day deposit return.",
      },
    ],
  },
];

export function getScenarioById(id: string): NegotiationScenario {
  return (
    NEGOTIATION_SCENARIOS.find((scenario) => scenario.id === id) ??
    NEGOTIATION_SCENARIOS[0]
  );
}
