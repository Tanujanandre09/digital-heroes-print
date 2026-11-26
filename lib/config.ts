import type { Config, Product } from "./types";

export function defaultConfig(p: Product): Config {
  return {
    w_mm: p.default_w_mm,
    h_mm: p.default_h_mm,
    material: p.materials[0]?.id ?? "",
    orientation: p.default_w_mm >= p.default_h_mm ? "landscape" : "portrait",
    quantity: Math.max(p.min_qty, p.discount_tiers[0]?.min_qty ?? p.min_qty),
  };
}

export function configToQuery(c: Config, extra: Record<string, string> = {}) {
  return new URLSearchParams({ w: String(c.w_mm), h: String(c.h_mm), m: c.material, o: c.orientation, q: String(c.quantity), ...extra }).toString();
}

export function configFromQuery(p: Product, sp: Record<string, string | string[] | undefined>): Config {
  const d = defaultConfig(p);
  const num = (k: string, f: number) => (sp[k] && Number.isFinite(Number(sp[k])) ? Number(sp[k]) : f);
  return {
    w_mm: num("w", d.w_mm),
    h_mm: num("h", d.h_mm),
    material: typeof sp.m === "string" && p.materials.some((m) => m.id === sp.m) ? sp.m : d.material,
    orientation: sp.o === "portrait" || sp.o === "landscape" ? sp.o : d.orientation,
    quantity: Math.round(num("q", d.quantity)),
  };
}
