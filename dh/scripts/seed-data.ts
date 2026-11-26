// Source of truth for catalogue seed data. Run `npx tsx scripts/build-seed.ts` to regenerate supabase/seed.sql.
import type { FitRules, TemplateEl } from "../lib/types";

const fit = (max_pt: number, min_pt = 6, min_tracking = -40): FitRules => ({ max_pt, min_pt, tracking: 0, min_tracking, shrink_to_fit: true });
let n = 0;
const id = () => `t${++n}`;
const text = (t: string, x: number, y: number, w: number, h: number, font: any, color: string, f: FitRules, extra: Partial<TemplateEl> = {}): TemplateEl =>
  ({ id: id(), type: "text", text: t, x, y, w, h, rotation: 0, font, color, align: "center", fit: f, ...extra }) as TemplateEl;
const rect = (x: number, y: number, w: number, h: number, fill: string): TemplateEl => ({ id: id(), type: "rect", x, y, w, h, rotation: 0, fill });

export const divisions = [
  { slug: "labels-stickers", name: "Labels & stickers", blurb: "Product labels, packaging seals and die-cut stickers on paper, vinyl and holographic stock.", sort_order: 1 },
  { slug: "race-numbers", name: "Race & event numbers", blurb: "Tear-proof bibs numbered straight from your entry list.", sort_order: 2 },
  { slug: "mtb-boards", name: "MTB boards", blurb: "Weatherproof bar boards for enduro, downhill and XC events.", sort_order: 3 },
  { slug: "stamps", name: "Stamps", blurb: "Self-inking and wood-mount stamps for offices, makers and notaries.", sort_order: 4 },
  { slug: "trophies", name: "Trophies", blurb: "Engraved plates for cups, shields and awards.", sort_order: 5 },
  { slug: "laser-cut", name: "Laser-cut work", blurb: "Signs, house numbers and cut shapes in birch ply and acrylic.", sort_order: 6 },
];

export const products = [
  {
    division: "labels-stickers", slug: "custom-labels", name: "Custom labels & stickers",
    description: "Any size from 20 mm to 300 mm. Kiss-cut on the roll or sheet.",
    size_mode: "range", min_w_mm: 20, max_w_mm: 300, min_h_mm: 20, max_h_mm: 300, default_w_mm: 70, default_h_mm: 50,
    materials: [
      { id: "paper-matte", name: "Matte paper", rate_per_cm2: 0.6 },
      { id: "vinyl-gloss", name: "Gloss vinyl", rate_per_cm2: 0.9 },
      { id: "vinyl-clear", name: "Clear vinyl", rate_per_cm2: 1.1 },
      { id: "holographic", name: "Holographic", rate_per_cm2: 1.6 },
    ],
    base_unit_pence: 4, min_unit_pence: 8, setup_pence: 500,
    discount_tiers: [{ min_qty: 100, pct: 10 }, { min_qty: 250, pct: 15 }, { min_qty: 500, pct: 20 }, { min_qty: 1000, pct: 30 }],
    min_qty: 10, max_qty: 20000, bleed_mm: 2, safe_mm: 2, dpi: 300, supports_csv: false,
    templates: [
      { name: "Brand label", background: "#FFFFFF", elements: [
        rect(0, 0, 1, 0.08, "#15181D"),
        text("Hillside Honey", 0.05, 0.2, 0.9, 0.38, "dmserif", "#15181D", fit(60)),
        text("RAW WILDFLOWER · 340 g", 0.05, 0.64, 0.9, 0.16, "plexmono", "#5B6470", fit(14)),
        rect(0, 0.92, 1, 0.08, "#15181D"),
      ] },
      { name: "Bold sticker", background: "#D4006F", elements: [
        text("SALE", 0.05, 0.12, 0.9, 0.55, "archivo", "#FFFFFF", fit(120)),
        text("this weekend only", 0.05, 0.7, 0.9, 0.18, "lato-bold", "#FFFFFF", fit(24)),
      ] },
    ],
  },
  {
    division: "race-numbers", slug: "race-numbers", name: "Race numbers",
    description: "Tyvek or waterproof poly bibs. Upload your entry list as CSV and every bib is numbered and named for you.",
    size_mode: "range", min_w_mm: 100, max_w_mm: 260, min_h_mm: 80, max_h_mm: 200, default_w_mm: 210, default_h_mm: 148,
    materials: [
      { id: "tyvek", name: "Tyvek (tear-proof)", rate_per_cm2: 0.22 },
      { id: "poly-waterproof", name: "Waterproof poly", rate_per_cm2: 0.3 },
    ],
    base_unit_pence: 15, min_unit_pence: 40, setup_pence: 1500,
    discount_tiers: [{ min_qty: 100, pct: 10 }, { min_qty: 500, pct: 20 }, { min_qty: 1000, pct: 25 }],
    min_qty: 10, max_qty: 10000, bleed_mm: 3, safe_mm: 5, dpi: 300, supports_csv: true,
    templates: [
      { name: "Classic bib", background: "#FFFFFF", elements: [
        rect(0, 0, 1, 0.17, "#D4006F"),
        text("RIVERSIDE 10K 2026", 0.04, 0.02, 0.92, 0.13, "archivo", "#FFFFFF", fit(40)),
        text("214", 0.04, 0.22, 0.92, 0.54, "bebas", "#15181D", fit(260, 40, -60), { key: "number" }),
        text("Runner name", 0.04, 0.8, 0.92, 0.15, "lato-bold", "#15181D", fit(36, 10), { key: "name" }),
      ] },
    ],
  },
  {
    division: "mtb-boards", slug: "mtb-number-boards", name: "MTB number boards",
    description: "Correx or 1 mm polypropylene, pre-punched for cable ties.",
    size_mode: "range", min_w_mm: 150, max_w_mm: 250, min_h_mm: 130, max_h_mm: 220, default_w_mm: 200, default_h_mm: 180,
    materials: [
      { id: "correx-3", name: "Correx 3 mm", rate_per_cm2: 0.6 },
      { id: "pp-1", name: "Polypropylene 1 mm", rate_per_cm2: 0.8 },
    ],
    base_unit_pence: 60, min_unit_pence: 250, setup_pence: 1000,
    discount_tiers: [{ min_qty: 50, pct: 10 }, { min_qty: 100, pct: 15 }, { min_qty: 250, pct: 20 }],
    min_qty: 5, max_qty: 5000, bleed_mm: 3, safe_mm: 10, dpi: 300, supports_csv: true,
    templates: [
      { name: "Enduro plate", background: "#F2C200", elements: [
        text("ENDURO SERIES", 0.04, 0.0, 0.92, 0.14, "archivo", "#15181D", fit(30)),
        text("88", 0.04, 0.16, 0.92, 0.6, "archivo", "#15181D", fit(300, 40, -60), { key: "number" }),
        rect(0, 0.8, 1, 0.2, "#15181D"),
        text("RIDER NAME", 0.04, 0.83, 0.92, 0.14, "lato-bold", "#F2C200", fit(28, 8), { key: "name" }),
      ] },
    ],
  },
  {
    division: "stamps", slug: "self-inking-stamps", name: "Self-inking stamps",
    description: "Laser-engraved rubber in a self-inking or wood mount. Ready in two working days.",
    size_mode: "presets", min_w_mm: null, max_w_mm: null, min_h_mm: null, max_h_mm: null, default_w_mm: 47, default_h_mm: 18,
    size_presets: [
      { label: "38 × 14 mm", w_mm: 38, h_mm: 14 },
      { label: "47 × 18 mm", w_mm: 47, h_mm: 18 },
      { label: "58 × 22 mm", w_mm: 58, h_mm: 22 },
      { label: "40 × 40 mm", w_mm: 40, h_mm: 40 },
    ],
    materials: [
      { id: "self-ink-black", name: "Self-inking, black", rate_per_cm2: 25 },
      { id: "self-ink-blue", name: "Self-inking, blue", rate_per_cm2: 25 },
      { id: "wood-mount", name: "Wood mount", rate_per_cm2: 18 },
    ],
    base_unit_pence: 600, min_unit_pence: 900, setup_pence: 0,
    discount_tiers: [{ min_qty: 10, pct: 10 }, { min_qty: 25, pct: 15 }],
    min_qty: 1, max_qty: 500, bleed_mm: 0, safe_mm: 1, dpi: 600, supports_csv: false,
    templates: [
      { name: "Company stamp", background: "#FFFFFF", elements: [
        text("NORTHGATE TRADING LTD", 0.02, 0.02, 0.96, 0.34, "lato-bold", "#15181D", fit(14, 5)),
        text("14 Mill Lane, Leeds LS2 7AB", 0.02, 0.4, 0.96, 0.26, "lato", "#15181D", fit(10, 4)),
        text("0113 496 0000", 0.02, 0.7, 0.96, 0.26, "plexmono", "#15181D", fit(10, 4)),
      ] },
    ],
  },
  {
    division: "trophies", slug: "trophy-plates", name: "Engraved trophy plates",
    description: "Brushed metal or acrylic plates with adhesive backing.",
    size_mode: "presets", min_w_mm: null, max_w_mm: null, min_h_mm: null, max_h_mm: null, default_w_mm: 80, default_h_mm: 30,
    size_presets: [
      { label: "60 × 25 mm", w_mm: 60, h_mm: 25 },
      { label: "80 × 30 mm", w_mm: 80, h_mm: 30 },
      { label: "100 × 40 mm", w_mm: 100, h_mm: 40 },
    ],
    materials: [
      { id: "brushed-gold", name: "Brushed gold", rate_per_cm2: 6 },
      { id: "brushed-silver", name: "Brushed silver", rate_per_cm2: 6 },
      { id: "black-acrylic", name: "Black acrylic", rate_per_cm2: 9 },
    ],
    base_unit_pence: 450, min_unit_pence: 700, setup_pence: 0,
    discount_tiers: [{ min_qty: 10, pct: 10 }, { min_qty: 25, pct: 15 }, { min_qty: 50, pct: 20 }],
    min_qty: 1, max_qty: 1000, bleed_mm: 0, safe_mm: 3, dpi: 600, supports_csv: true,
    templates: [
      { name: "Winner plate", background: "#C9A54C", elements: [
        text("Club Championship", 0.02, 0.0, 0.96, 0.34, "dmserif", "#15181D", fit(20, 6)),
        text("A. Winner", 0.02, 0.38, 0.96, 0.34, "lato-bold", "#15181D", fit(18, 6), { key: "name" }),
        text("2026", 0.02, 0.76, 0.96, 0.24, "plexmono", "#15181D", fit(10, 5), { key: "year" }),
      ] },
    ],
  },
  {
    division: "laser-cut", slug: "laser-cut-signs", name: "Laser-cut signs",
    description: "Engraved and cut signs in birch ply or acrylic, up to 600 mm.",
    size_mode: "range", min_w_mm: 50, max_w_mm: 600, min_h_mm: 50, max_h_mm: 400, default_w_mm: 300, default_h_mm: 150,
    materials: [
      { id: "birch-3", name: "Birch ply 3 mm", rate_per_cm2: 1.8 },
      { id: "acrylic-black", name: "Black acrylic 3 mm", rate_per_cm2: 2.6 },
      { id: "acrylic-gold", name: "Gold mirror acrylic", rate_per_cm2: 3.4 },
    ],
    base_unit_pence: 150, min_unit_pence: 300, setup_pence: 1500,
    discount_tiers: [{ min_qty: 25, pct: 10 }, { min_qty: 100, pct: 20 }],
    min_qty: 1, max_qty: 2000, bleed_mm: 0, safe_mm: 5, dpi: 300, supports_csv: false,
    templates: [
      { name: "House sign", background: "#D8B58A", elements: [
        text("27", 0.02, 0.02, 0.36, 0.96, "dmserif", "#3B2A1A", fit(400, 40)),
        text("Orchard Row", 0.4, 0.3, 0.58, 0.4, "lato-bold", "#3B2A1A", fit(80, 12)),
      ] },
    ],
  },
];

/** Gallery pieces: [division, product slug, template index, title, caption, size, text overrides]. */
export const gallery: [string, string, number, string, string, [number, number], Record<number, string>][] = [
  ["labels-stickers", "custom-labels", 0, "Honey jar labels", "Matte paper, 2,000 on a roll", [70, 50], {}],
  ["labels-stickers", "custom-labels", 1, "Weekend sale stickers", "Gloss vinyl, kiss-cut sheets", [60, 60], {}],
  ["race-numbers", "race-numbers", 0, "Riverside 10K bibs", "1,240 bibs merged from the entry list", [210, 148], { 2: "1187", 3: "Priya Raman" }],
  ["mtb-boards", "mtb-number-boards", 0, "Enduro series boards", "Correx, punched for ties", [200, 180], { 1: "42", 3: "SAM OKAFOR" }],
  ["stamps", "self-inking-stamps", 0, "Office stamp", "47 × 18 mm, self-inking black", [47, 18], {}],
  ["trophies", "trophy-plates", 0, "Club championship plates", "Brushed gold, 24 names", [80, 30], { 1: "R. Desai" }],
  ["laser-cut", "laser-cut-signs", 0, "House sign", "Birch ply, oiled finish", [300, 150], {}],
];
