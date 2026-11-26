import type { Config, Product } from "./types";

export type Quote = {
  ok: boolean;
  errors: string[];
  area_cm2: number;
  material: string;
  unit_before_discount: number; // pence, ex VAT
  discount_pct: number;
  unit: number;                 // pence, ex VAT, after discount
  setup: number;
  subtotal: number;             // ex VAT
  vat: number;
  total: number;                // inc VAT
  unit_inc_vat: number;
  vat_rate: number;
  next_tier: { min_qty: number; pct: number; unit_inc_vat: number } | null;
};

/** Effective (w, h) after orientation. Landscape means the long edge is horizontal. */
export function orientedSize(c: Pick<Config, "w_mm" | "h_mm" | "orientation">) {
  const long = Math.max(c.w_mm, c.h_mm);
  const short = Math.min(c.w_mm, c.h_mm);
  return c.orientation === "landscape" ? { w: long, h: short } : { w: short, h: long };
}

export function validateConfig(p: Product, c: Config): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(c.w_mm) || !Number.isFinite(c.h_mm) || c.w_mm <= 0 || c.h_mm <= 0) {
    errors.push("Enter a width and height.");
  } else if (p.size_mode === "range") {
    // Validate the un-oriented dimensions against the product's limits; orientation only swaps them.
    const long = Math.max(c.w_mm, c.h_mm), short = Math.min(c.w_mm, c.h_mm);
    const maxLong = Math.max(p.max_w_mm ?? Infinity, p.max_h_mm ?? Infinity);
    const maxShort = Math.min(p.max_w_mm ?? Infinity, p.max_h_mm ?? Infinity);
    const minShort = Math.min(p.min_w_mm ?? 0, p.min_h_mm ?? 0);
    if (short < minShort) errors.push(`Smallest side must be at least ${minShort} mm.`);
    if (long > maxLong || short > maxShort) errors.push(`Largest size is ${p.max_w_mm} × ${p.max_h_mm} mm.`);
  } else {
    const match = p.size_presets.some(
      (s) => (s.w_mm === c.w_mm && s.h_mm === c.h_mm) || (s.w_mm === c.h_mm && s.h_mm === c.w_mm),
    );
    if (!match) errors.push("Choose one of the listed sizes.");
  }
  if (!p.materials.some((m) => m.id === c.material)) errors.push("Choose a material.");
  if (!Number.isInteger(c.quantity) || c.quantity < p.min_qty) errors.push(`Minimum order is ${p.min_qty}.`);
  if (c.quantity > p.max_qty) errors.push(`Maximum order is ${p.max_qty.toLocaleString()}. Contact us for larger runs.`);
  return errors;
}

function tierFor(p: Product, qty: number) {
  return [...p.discount_tiers].sort((a, b) => b.min_qty - a.min_qty).find((t) => qty >= t.min_qty) ?? null;
}

function unitFor(p: Product, c: Config) {
  const area = (c.w_mm * c.h_mm) / 100; // mm² -> cm²
  const mat = p.materials.find((m) => m.id === c.material);
  const raw = p.base_unit_pence + area * (mat?.rate_per_cm2 ?? 0);
  return { area, mat, unit: Math.max(p.min_unit_pence, Math.round(raw)) };
}

/**
 * The single pricing function. The browser calls it for the live calculator;
 * the server calls it again at checkout and ignores any price the client sends.
 */
export function quote(p: Product, c: Config, vatRatePct: number): Quote {
  const errors = validateConfig(p, c);
  const { area, mat, unit } = unitFor(p, c);
  const qty = Math.max(0, Math.floor(c.quantity || 0));
  const tier = tierFor(p, qty);
  const pct = tier?.pct ?? 0;
  const discUnit = Math.round(unit * (1 - pct / 100));
  const subtotal = discUnit * qty + p.setup_pence;
  const vat = Math.round((subtotal * vatRatePct) / 100);
  const inc = (n: number) => Math.round(n * (1 + vatRatePct / 100));

  const next = [...p.discount_tiers].sort((a, b) => a.min_qty - b.min_qty).find((t) => t.min_qty > qty) ?? null;

  return {
    ok: errors.length === 0,
    errors,
    area_cm2: Math.round(area * 100) / 100,
    material: mat?.name ?? "",
    unit_before_discount: unit,
    discount_pct: pct,
    unit: discUnit,
    setup: p.setup_pence,
    subtotal,
    vat,
    total: subtotal + vat,
    unit_inc_vat: inc(discUnit),
    vat_rate: vatRatePct,
    next_tier: next ? { ...next, unit_inc_vat: inc(Math.round(unit * (1 - next.pct / 100))) } : null,
  };
}

export function money(pence: number, currency = process.env.NEXT_PUBLIC_CURRENCY || "GBP") {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(pence / 100);
}

export const VAT_RATE = Number(process.env.NEXT_PUBLIC_VAT_RATE ?? 20);
