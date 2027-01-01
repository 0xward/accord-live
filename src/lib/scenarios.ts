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
      "Wholesale order of 40 handcrafted solid-teak dining chairs (USD 7,400). Attached pro-forma quote specifies FOB Port of Semarang and non-refundable deposit after milling begins.",
    referenceDocument: {
      id: "doc-jpr-2027-04",
      fileName: "ProForma-Quote-JPR-2027-04.pdf",
      documentType: "Export Pro-Forma Quotation",
      currency: "USD",
      declaredDealValue: 7400,
      summary:
        "40 solid-teak dining chairs at USD 185/unit (USD 7,400 total), FOB Port of Semarang, 14-day workshop production lead time after 40% non-refundable deposit.",
      source: "preset",
      uploadedAt: "2027-01-01T00:00:00.000Z",
      clauses: [
        {
          section: "Quote §1",
          topic: "Pricing & Quantity",
          verbatim: "40 units Grade-A Solid Teak Dining Chair (Natural Oil) @ USD 185.00/unit = USD 7,400.00.",
          implication: "Unit price covers workshop fabrication and export crating only.",
        },
        {
          section: "Quote §2",
          topic: "Incoterms & Freight Liability",
          verbatim: "Delivery Basis: FOB Port of Semarang (IDSRG). Ocean freight, marine insurance, US customs duties, and LA drayage are borne solely by Buyer.",
          implication: "Seller's financial and timing obligation ends when crated goods clear the Semarang vessel rail.",
        },
        {
          section: "Quote §3",
          topic: "Lead Time & Deposit",
          verbatim: "Production Lead Time: 14 calendar days from receipt of 40% deposit (USD 2,960). Deposit is non-refundable once kiln-dried timber cutting starts.",
          implication: "14 days is dispatch readiness at Semarang—not arrival in Los Angeles (which adds 26–34 days by ocean).",
        },
        {
          section: "Quote §4",
          topic: "Quality Warranty",
          verbatim: "Verified manufacturing defects documented within 7 days of arrival are replaced free of charge on next shipment.",
          implication: "Covers craftsmanship defects; transit damage is covered under buyer's marine insurance.",
        },
      ],
    },
    turns: [
      {
        side: "A",
        speakerName: "Budi Santoso",
        text: "Untuk 40 kursi jati solid finishing natural, harganya 185 dolar per unit. Barang siap kirim dua minggu setelah DP 40 persen masuk.",
        note: "Classic 'siap kirim 2 minggu' (ex-workshop dispatch vs buyer's arrival expectation) and unstated deposit forfeiture.",
      },
      {
        side: "B",
        speakerName: "Claire Vance",
        text: "185 dollars per chair works for us, so 7,400 total. Having them delivered to our Los Angeles showroom in two weeks is perfect for our opening, and I assume shipping and US customs are included in the 7,400.",
        note: "Directly contradicts Quote §2 (FOB Semarang, buyer pays freight & US customs) and Quote §3 (14 days is factory dispatch, not LA arrival).",
      },
      {
        side: "A",
        speakerName: "Budi Santoso",
        text: "Oh bukan, harga itu FOB Pelabuhan Semarang, jadi ongkir laut dan bea cukai Amerika ditanggung pembeli. Kalau batal setelah kayu dipotong, DP tidak bisa kembali, tapi kalau ada cacat produksi saat tiba kami ganti unit baru.",
        note: "Reasserts FOB Semarang, non-refundable deposit after cutting, and defect replacement warranty.",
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
      "Cross-border brand identity & web design engagement (JPY 1,200,000 ≈ USD 8,000). Proposal caps revisions at 3 rounds and ties source-file IP transfer to final payment.",
    referenceDocument: {
      id: "doc-tky-19",
      fileName: "Studio-Proposal-TKY-2027-19.pdf",
      documentType: "Creative Services Proposal",
      currency: "USD",
      declaredDealValue: 8000,
      summary:
        "Brand identity & marketing web design for JPY 1,200,000 (~USD 8,000), 50% upfront retainer, maximum 3 revision rounds, IP transferred only upon 100% settlement.",
      source: "preset",
      uploadedAt: "2027-01-01T00:00:00.000Z",
      clauses: [
        {
          section: "Proposal §1",
          topic: "Fee & Currency",
          verbatim: "Total Fee: JPY 1,200,000 (invoiced in JPY; ~USD 8,000 reference). 50% upfront deposit required before kickoff; 50% on final delivery.",
          implication: "Client bears FX variance if paying from USD; Net-30 post-launch is not authorized.",
        },
        {
          section: "Proposal §2",
          topic: "Revision Cap",
          verbatim: "Includes up to 3 structured revision rounds. Additional rounds billed at JPY 15,000/hour (~USD 100/hr).",
          implication: "Unlimited revisions are explicitly excluded.",
        },
        {
          section: "Proposal §3",
          topic: "Intellectual Property Transfer",
          verbatim: "Full ownership of Figma source files transfers to Client strictly upon receipt of 100% of invoiced fees.",
          implication: "Client cannot claim source-file IP prior to final settlement.",
        },
      ],
    },
    turns: [
      {
        side: "A",
        speakerName: "Kenji Takahashi",
        text: "ブランド設計とウェブデザイン一式で120万円です。修正は常識的な範囲で柔軟に対応します。納品は月末を予定しています。",
        note: "Quotes 1.2M JPY with culturally polite 'flexible revisions within reason' which sounds open-ended in English.",
      },
      {
        side: "B",
        speakerName: "Marcus Reid",
        text: "Eight thousand dollars flat works for us. So we get full ownership of all Figma source files right away and unlimited revisions until launch, paid net-30 after launch.",
        note: "Contradicts Proposal §1 (JPY invoicing + 50% upfront), §2 (3-round cap), and §3 (IP transfer only after full payment).",
      },
      {
        side: "A",
        speakerName: "Kenji Takahashi",
        text: "無制限の修正は含まれません。修正は3ラウンドまでで、追加は1時間あたり1万5千円です。全額お支払い完了後にソースファイルの権利を譲渡します。着手金50パーセントは先払いでお願いします。",
        note: "Enforces 3-round cap, IP transfer upon full settlement, and 50% upfront deposit.",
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
      "Six-month residential villa lease (IDR 120,000,000 ≈ USD 7,500 + IDR 15,000,000 security deposit). Terms sheet excludes prepaid electricity and early-termination refunds.",
    referenceDocument: {
      id: "doc-ubd-06",
      fileName: "Villa-Lease-Terms-UBD-06.pdf",
      documentType: "Residential Lease Terms Sheet",
      currency: "USD",
      declaredDealValue: 7500,
      summary:
        "6-month villa lease at IDR 120M (~USD 7,500) paid upfront + IDR 15M (~USD 940) deposit. Pool & garden included; PLN prepaid electricity paid by tenant; no early-exit rent refund.",
      source: "preset",
      uploadedAt: "2027-01-01T00:00:00.000Z",
      clauses: [
        {
          section: "Lease §2",
          topic: "Included vs Excluded Utilities",
          verbatim: "Rent includes pool maintenance, gardening, and fiber Wi-Fi. PLN prepaid electricity tokens are paid directly by Tenant according to usage.",
          implication: "Villa is not 'all-inclusive'; heavy AC use adds ~$180–$300/month.",
        },
        {
          section: "Lease §4",
          topic: "Early Departure & Deposit Return",
          verbatim: "Prepaid 6-month rent is non-refundable upon early departure. Security deposit (IDR 15,000,000) is refunded within 3 business days after checkout inspection.",
          implication: "1-month notice does not entitle tenant to pro-rata rent refund or instant cash return on checkout day.",
        },
      ],
    },
    turns: [
      {
        side: "A",
        speakerName: "Made Wijaya",
        text: "Sewa enam bulan total 120 juta rupiah dibayar di depan, sudah termasuk bersih-bersih kolam dan taman. Deposit keamanan 15 juta rupiah.",
        note: "Omits electricity responsibility and early-departure forfeiture verbally.",
      },
      {
        side: "B",
        speakerName: "Camille Laurent",
        text: "C'est parfait pour six mois tout compris avec l'électricité. Si je dois rentrer à Paris plus tôt avec un mois de préavis, vous me remboursez les mois restants et la caution le jour du départ ?",
        note: "Directly contradicts Lease §2 (electricity excluded) and Lease §4 (no early-exit refund, 3-business-day deposit return).",
      },
      {
        side: "A",
        speakerName: "Made Wijaya",
        text: "Listrik token dibayar penyewa sesuai pemakaian. Kalau keluar lebih cepat, sewa yang sudah dibayar tidak bisa kembali, tapi deposit 15 juta dikembalikan maksimal tiga hari kerja setelah cek kondisi vila.",
        note: "Clarifies tenant pays electricity, non-refundable rent on early exit, and 3-day deposit refund.",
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
