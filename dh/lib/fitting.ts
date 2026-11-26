import type { FitRules } from "./types";

export const PT_TO_MM = 25.4 / 72;

/** Width in mm of `text` set at `sizePt` with zero tracking. */
export type Measure = (text: string, sizePt: number) => number;

export type FitResult = {
  size_pt: number;
  tracking: number; // 1/1000 em
  width_mm: number;
  overflow: boolean;
};

export function trackedWidth(measure: Measure, text: string, sizePt: number, tracking: number) {
  const n = [...text].length;
  return measure(text, sizePt) + Math.max(0, n - 1) * (tracking / 1000) * sizePt * PT_TO_MM;
}

/**
 * Per-placeholder fitting (§04, §07). Order of operations:
 *   1. Start at max_pt, capped so the cap height fits the box height.
 *   2. Tighten tracking toward min_tracking.
 *   3. Shrink the size toward min_pt (if shrink_to_fit).
 *   4. If it still does not fit, report overflow so the UI / merge report can flag it.
 * Shrinking uses a binary search so long CSV runs stay fast.
 */
export function fitText(text: string, boxW: number, boxH: number, r: FitRules, measure: Measure): FitResult {
  const heightCap = boxH / (PT_TO_MM * 1.0); // text size (em) may not exceed the box height
  let size = Math.max(r.min_pt, Math.min(r.max_pt, heightCap));
  if (!text) return { size_pt: size, tracking: r.tracking, width_mm: 0, overflow: false };

  const fits = (s: number, t: number) => trackedWidth(measure, text, s, t) <= boxW + 1e-6;

  if (fits(size, r.tracking)) return done(size, r.tracking);

  // Step 2: tracking, in 5-unit steps.
  for (let t = r.tracking - 5; t >= r.min_tracking; t -= 5) {
    if (fits(size, t)) return done(size, t);
  }
  const t = r.min_tracking;

  // Step 3: shrink.
  if (r.shrink_to_fit && fits(r.min_pt, t)) {
    let lo = r.min_pt, hi = size;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid, t)) lo = mid; else hi = mid;
    }
    return done(Math.floor(lo * 10) / 10, t);
  }
  const fallback = r.shrink_to_fit ? r.min_pt : size;
  return { size_pt: fallback, tracking: t, width_mm: trackedWidth(measure, text, fallback, t), overflow: true };

  function done(s: number, tr: number): FitResult {
    return { size_pt: s, tracking: tr, width_mm: trackedWidth(measure, text, s, tr), overflow: false };
  }
}
