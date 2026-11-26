import type { Box, DesignDoc, DesignEl, Product, Template } from "./types";

export const uid = () => Math.random().toString(36).slice(2, 10);

export function printAreaFor(p: Pick<Product, "safe_mm">, w: number, h: number): Box {
  const s = p.safe_mm;
  return { x: s, y: s, w: Math.max(1, w - 2 * s), h: Math.max(1, h - 2 * s) };
}

/** Turn a fractional template into a real document at the chosen size. */
export function materialize(t: Template, p: Product, w: number, h: number): DesignDoc {
  const pa = printAreaFor(p, w, h);
  return {
    w_mm: w,
    h_mm: h,
    bleed_mm: p.bleed_mm,
    printArea: pa,
    background: t.background,
    elements: t.elements.map((e) => ({
      ...e,
      id: uid(),
      x: pa.x + e.x * pa.w,
      y: pa.y + e.y * pa.h,
      w: e.w * pa.w,
      h: e.h * pa.h,
    })) as DesignEl[],
  };
}

/** Rescale an existing document when the customer changes size, keeping layout proportional. */
export function resize(doc: DesignDoc, p: Product, w: number, h: number): DesignDoc {
  const from = doc.printArea;
  const to = printAreaFor(p, w, h);
  const sx = to.w / from.w, sy = to.h / from.h;
  return {
    ...doc,
    w_mm: w,
    h_mm: h,
    bleed_mm: p.bleed_mm,
    printArea: to,
    elements: doc.elements.map((e) =>
      clampToArea({ ...e, x: to.x + (e.x - from.x) * sx, y: to.y + (e.y - from.y) * sy, w: e.w * sx, h: e.h * sy }, to),
    ),
  };
}

/** Axis-aligned bounds of a rotated element. */
export function rotatedBounds(e: Pick<DesignEl, "x" | "y" | "w" | "h" | "rotation">): Box {
  const r = (e.rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const bw = e.w * c + e.h * s, bh = e.w * s + e.h * c;
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
}

/**
 * The print-area constraint (§06). Shrinks an element that is too big for the
 * area at its rotation, then slides it back inside. Called on every drag,
 * resize, rotate and load, and again on the server before a proof is made.
 */
export function clampToArea<T extends DesignEl>(e: T, a: Box): T {
  let el = { ...e, w: Math.max(1, e.w), h: Math.max(1, e.h) };
  let b = rotatedBounds(el);
  const scale = Math.min(1, a.w / b.w, a.h / b.h);
  if (scale < 1) {
    const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    el = { ...el, w: el.w * scale, h: el.h * scale };
    el.x = cx - el.w / 2;
    el.y = cy - el.h / 2;
    b = rotatedBounds(el);
  }
  let dx = 0, dy = 0;
  if (b.x < a.x) dx = a.x - b.x;
  else if (b.x + b.w > a.x + a.w) dx = a.x + a.w - (b.x + b.w);
  if (b.y < a.y) dy = a.y - b.y;
  else if (b.y + b.h > a.y + a.h) dy = a.y + a.h - (b.y + b.h);
  return { ...el, x: el.x + dx, y: el.y + dy };
}

export function enforceDoc(doc: DesignDoc): DesignDoc {
  return { ...doc, elements: doc.elements.map((e) => clampToArea(e, doc.printArea)) };
}

/** Swap {{placeholders}} / keyed text elements for one CSV row. */
export function mergeRow(doc: DesignDoc, row: Record<string, string>): DesignDoc {
  const lower: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) lower[k.trim().toLowerCase()] = String(v ?? "").trim();
  return {
    ...doc,
    elements: doc.elements.map((e) => {
      if (e.type !== "text") return e;
      if (e.key && lower[e.key.toLowerCase()] !== undefined) return { ...e, text: lower[e.key.toLowerCase()] };
      return { ...e, text: e.text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, k) => lower[k.toLowerCase()] ?? "") };
    }),
  };
}

export function placeholderKeys(doc: DesignDoc): string[] {
  const keys = new Set<string>();
  for (const e of doc.elements) {
    if (e.type !== "text") continue;
    if (e.key) keys.add(e.key.toLowerCase());
    for (const m of e.text.matchAll(/\{\{\s*([\w-]+)\s*\}\}/g)) keys.add(m[1].toLowerCase());
  }
  return [...keys];
}
