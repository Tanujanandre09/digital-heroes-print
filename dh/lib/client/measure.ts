"use client";
import { PT_TO_MM } from "../fitting";
import type { MeasureFor } from "../svg";
import { FONTS, type FontId } from "../types";

let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();

/** Browser measurement at 100px, scaled to mm. Close to the server's glyph metrics; the server proof is authoritative. */
export const measureFor: MeasureFor = (font: FontId) => (text, sizePt) => {
  if (!text) return 0;
  const key = font + "\u0000" + text;
  let w100 = cache.get(key);
  if (w100 === undefined) {
    if (!ctx) ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return text.length * sizePt * PT_TO_MM * 0.5;
    const f = FONTS[font];
    ctx.font = `${f.weight} 100px "${f.family}"`;
    w100 = ctx.measureText(text).width;
    cache.set(key, w100);
  }
  return (w100 / 100) * sizePt * PT_TO_MM;
};

export async function loadDesignFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all(Object.values(FONTS).map((f) => document.fonts.load(`${f.weight} 40px "${f.family}"`)));
  cache.clear();
}
