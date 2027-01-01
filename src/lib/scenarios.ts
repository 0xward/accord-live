import type { NegotiationScenario } from "./types";

export const NEGOTIATION_SCENARIOS: NegotiationScenario[] = [
  {
    id: "jepara-teak-export",
    lotCode: "LOT #JPR-2704",
    origin: "Jepara, Central Java → Los Angeles",
    specLine: "40 Solid Teak Dining Chairs · FOB Semarang · USD 7,400",
    imageUrl: "/crafts/jepara-dining-chairs.jpg",
    title: "Jepara Teak Dining Chairs Export",
    subtitle: "Indonesia ↔ United States · Wholesale Craft Order",
    partyAName: "Budi Santoso",
    partyARole: "Master Workshop, Jepara",
    partyALang: "id",
    partyBName: "Claire Vance",
    partyBRole: "Boutique Buyer, Los Angeles",
    partyBLang: "en",
    context:
      "Wholesale order of 40 handcrafted Grade-A solid teak dining chairs (USD 7,400). Attached pro-forma quote specifies FOB Port of Semarang and non-refundable deposit once timber cutting begins.",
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
          verbatim:
            "40 units Grade-A Solid Teak Dining Chair (Natural Oil) @ USD 185.00/unit = USD 7,400.00.",
          implication: "Unit price covers workshop fabrication and export crating only.",
        },
        {
          section: "Quote §2",
          topic: "Incoterms & Freight Liability",
          verbatim:
            "Delivery Basis: FOB Port of Semarang (IDSRG). Ocean freight, marine insurance, US customs duties, and LA drayage are borne solely by Buyer.",
          implication:
            "Seller's financial and timing obligation ends when crated goods clear the Semarang vessel rail.",
        },
        {
          section: "Quote §3",
          topic: "Lead Time & Deposit",
          verbatim:
            "Production Lead Time: 14 calendar days from receipt of 40% deposit (USD 2,960). Deposit is non-refundable once kiln-dried timber cutting starts.",
          implication:
            "14 days is dispatch readiness at Semarang—not arrival in Los Angeles (which adds 26–34 days by ocean).",
        },
        {
          section: "Quote §4",
          topic: "Quality Warranty",
          verbatim:
            "Verified manufacturing defects documented within 7 days of arrival are replaced free of charge on next shipment.",
          implication:
            "Covers craftsmanship defects; transit damage is covered under buyer's marine insurance.",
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
    id: "jepara-relief-tokyo",
    lotCode: "LOT #JPR-2719",
    origin: "Jepara, Central Java → Tokyo",
    specLine: "6 Tree-of-Life Carved Relief Panels · SVLK · USD 11,400",
    imageUrl: "/crafts/jepara-teak-relief.jpg",
    title: "Jepara Carved Relief Panels Export",
    subtitle: "Indonesia ↔ Japan · Boutique Hotel Wall Art Commission",
    partyAName: "Hendra Kusuma",
    partyARole: "Carving Atelier, Jepara",
    partyALang: "id",
    partyBName: "Kenji Takahashi",
    partyBRole: "Hospitality Director, Tokyo",
    partyBLang: "ja",
    context:
      "Commission of 6 hand-carved Javanese 'Tree of Life' solid-teak wall relief panels (150×150cm, USD 11,400 total) for a Tokyo boutique ryokan. Export spec caps motif revisions at 1 chalk mockup and excludes air freight.",
    referenceDocument: {
      id: "doc-jpr-tky-19",
      fileName: "Export-Spec-JPR-TKY-19.pdf",
      documentType: "Artisan Commission & Export Spec",
      currency: "USD",
      declaredDealValue: 11400,
      summary:
        "6 hand-carved solid teak relief panels @ USD 1,900 each (USD 11,400 total), SVLK timber legality included, 1 pre-carving chalk drawing revision, FOB Semarang sea freight.",
      source: "preset",
      uploadedAt: "2027-01-01T00:00:00.000Z",
      clauses: [
        {
          section: "Spec §1",
          topic: "Timber Grade & SVLK Certificate",
          verbatim:
            "6 panels Grade-A Kiln-Dried Teak (MC 10–12%), 4.5cm deep hand relief, with Indonesian SVLK Timber Legality Certificate @ USD 1,900/panel = USD 11,400.",
          implication: "Covers timber, carving labor, SVLK export legality, and ISPM-15 fumigated wooden crate.",
        },
        {
          section: "Spec §2",
          topic: "Carving Motif Revisions",
          verbatim:
            "Includes 1 full-scale chalk sketch approval before chiseling begins. Post-carving motif modifications are billed at USD 320/panel.",
          implication: "Once hand chiseling starts, free layout/motif changes are no longer possible.",
        },
        {
          section: "Spec §3",
          topic: "Freight & Tokyo Delivery",
          verbatim:
            "Quoted FOB Semarang for ocean LCL container (~18 days to Port of Tokyo). Express air freight and Japanese import consumption tax (10%) are excluded.",
          implication: "Air-freighting 6 solid teak crates (~420 kg) adds ~$2,400–$3,100 over sea freight.",
        },
      ],
    },
    turns: [
      {
        side: "A",
        speakerName: "Hendra Kusuma",
        text: "Untuk 6 panel ukir relief Pohon Kehidupan kayu jati oven, totalnya 11.400 dolar sudah termasuk sertifikat kayu legal SVLK. Detail motif bisa kita sesuaikan sebelum mulai dipahat.",
        note: "Clearly states USD 11,400 + SVLK legality, with flexible-sounding phrasing on motif adjustments.",
      },
      {
        side: "B",
        speakerName: "Kenji Takahashi",
        text: "1万1400ドルで問題ありません。東京のホテル開業に間に合わせるため、航空便で直接納品していただき、日本の輸入消費税も込みで、彫り上がりの確認後に細かい鳥の位置調整も無料で対応していただけますか？",
        note: "Directly contradicts Spec §2 (free post-carving modifications) and Spec §3 (express air freight + 10% Japan import tax included in $11,400).",
      },
      {
        side: "A",
        speakerName: "Hendra Kusuma",
        text: "Harga 11.400 dolar hanya FOB Semarang lewat kapal laut dan belum termasuk kargo udara maupun pajak impor Jepang 10 persen. Perubahan motif gratis hanya pada sketsa kapur sebelum pahat dimulai.",
        note: "Re-anchors FOB sea freight, excludes air cargo & 10% Japan import tax, and enforces pre-carving revision cutoff.",
      },
    ],
  },
  {
    id: "ubud-heritage-doors",
    lotCode: "LOT #UBD-2706",
    origin: "Ubud, Bali → Paris",
    specLine: "4 Pairs Carved Teak Heritage Doors · Custom Gebyok · USD 9,600",
    imageUrl: "/crafts/ubud-carved-doors.jpg",
    title: "Ubud Heritage Carved Doors Export",
    subtitle: "Indonesia ↔ France · Architectural Millwork Order",
    partyAName: "Made Wijaya",
    partyARole: "Heritage Woodworks, Ubud",
    partyALang: "id",
    partyBName: "Camille Laurent",
    partyBRole: "Interior Architect, Paris",
    partyBLang: "fr",
    context:
      "Four custom pairs of hand-carved Javanese/Balinese solid-teak double doors (USD 9,600 total) for a Paris showroom. Terms sheet requires 50% non-refundable timber deposit and excludes EU VAT & Paris curbside delivery.",
    referenceDocument: {
      id: "doc-ubd-par-06",
      fileName: "Artisan-Quote-UBD-PAR-06.pdf",
      documentType: "Architectural Export Quotation",
      currency: "USD",
      declaredDealValue: 9600,
      summary:
        "4 custom pairs solid-teak carved double doors @ USD 2,400/pair (USD 9,600 total), 50% non-refundable custom-sizing deposit, Ex-Works/FOB Surabaya excluding EU VAT (20%) & French customs.",
      source: "preset",
      uploadedAt: "2027-01-01T00:00:00.000Z",
      clauses: [
        {
          section: "Quote §1",
          topic: "Custom Sizing & Deposit",
          verbatim:
            "4 pairs hand-carved teak heritage double doors (custom 240×140cm frame) @ USD 2,400/pair = USD 9,600. 50% deposit (USD 4,800) is non-refundable once bespoke joinery begins.",
          implication: "Custom architectural dimensions cannot be resold locally if cancelled.",
        },
        {
          section: "Quote §2",
          topic: "EU VAT, Phytosanitary & Freight",
          verbatim:
            "Price is FOB Port of Surabaya including ISPM-15 export crate. Ocean freight to Le Havre, French customs clearance, 20% EU import VAT, and Paris crane/curbside delivery are Buyer's responsibility.",
          implication: "EU VAT (20%) + sea freight to Le Havre + Paris trucking adds ~$3,400+ in buyer landed costs.",
        },
      ],
    },
    turns: [
      {
        side: "A",
        speakerName: "Made Wijaya",
        text: "Untuk 4 pasang pintu ukir jati klasik ukuran khusus proyek Paris, harganya 2.400 dolar per pasang jadi total 9.600 dolar. Kita mulai pengerjaan setelah DP 50 persen masuk.",
        note: "Quotes bespoke USD 9,600 price and 50% deposit trigger without verbally detailing EU VAT exclusion or non-refundability.",
      },
      {
        side: "B",
        speakerName: "Camille Laurent",
        text: "Parfait pour 9 600 dollars tout compris livré devant notre showroom à Paris avec la TVA française incluse. Et si notre client change les dimensions dans trois semaines, on peut annuler et récupérer l'acompte ?",
        note: "Contradicts Quote §1 (50% deposit non-refundable on custom joinery) and Quote §2 (FOB Surabaya, excludes ocean freight, 20% EU VAT, and Paris delivery).",
      },
      {
        side: "A",
        speakerName: "Made Wijaya",
        text: "Harga 9.600 dolar itu FOB Surabaya, jadi ongkir ke Le Havre, pengiriman ke Paris, dan PPN impor Uni Eropa 20 persen ditanggung pembeli. Karena ukuran khusus, DP 50 persen tidak bisa dikembalikan setelah kayu dipotong.",
        note: "Clarifies FOB Surabaya, buyer-paid EU VAT & Paris trucking, and non-refundable custom-millwork deposit.",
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
