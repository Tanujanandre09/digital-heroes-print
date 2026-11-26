import { fitText, PT_TO_MM, type Measure } from "./fitting";
import { FONTS, type DesignDoc, type FontId, type TextEl } from "./types";

export type MeasureFor = (font: FontId) => Measure;

export type TextLayout = {
  size_pt: number;
  size_mm: number;
  tracking: number;
  spacing_mm: number; // letter-spacing in mm
  x: number;          // left edge of the set line, unrotated
  baseline: number;
  width_mm: number;
  overflow: boolean;
};

/** One text-layout function for designer, proof, PNG and PDF, so all four agree. */
export function layoutText(el: TextEl, measureFor: MeasureFor): TextLayout {
  const fit = fitText(el.text, el.w, el.h, el.fit, measureFor(el.font));
  const size_mm = fit.size_pt * PT_TO_MM;
  const x =
    el.align === "left" ? el.x : el.align === "right" ? el.x + el.w - fit.width_mm : el.x + (el.w - fit.width_mm) / 2;
  return {
    size_pt: fit.size_pt,
    size_mm,
    tracking: fit.tracking,
    spacing_mm: (fit.tracking / 1000) * size_mm,
    x,
    baseline: el.y + el.h / 2 + size_mm * 0.35, // visually centres cap height in the box
    width_mm: fit.width_mm,
    overflow: fit.overflow,
  };
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type SvgOptions = {
  measure: MeasureFor;
  resolveImage: (src: string) => string | undefined;
  /** print: bleed + artwork only. proof: adds trim/safe guides and a watermark. screen: trim only, no guides. */
  mode: "print" | "proof" | "screen";
  proofLabel?: string;
  pxWidth?: number;
  fontCss?: string;
};

export function docToSvg(doc: DesignDoc, o: SvgOptions): string {
  const b = o.mode === "screen" ? 0 : doc.bleed_mm;
  const vbW = doc.w_mm + 2 * b, vbH = doc.h_mm + 2 * b;
  const px = o.pxWidth ?? 800;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${px}" height="${Math.round((px * vbH) / vbW)}" viewBox="${-b} ${-b} ${vbW} ${vbH}">`,
  );
  if (o.fontCss) parts.push(`<style>${o.fontCss}</style>`);
  parts.push(`<rect x="${-b}" y="${-b}" width="${vbW}" height="${vbH}" fill="${esc(doc.background)}"/>`);

  for (const el of doc.elements) {
    const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    const tf = el.rotation ? ` transform="rotate(${el.rotation} ${cx} ${cy})"` : "";
    if (el.type === "rect") {
      parts.push(`<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="${el.radius ?? 0}" fill="${esc(el.fill)}"${tf}/>`);
    } else if (el.type === "image") {
      const href = o.resolveImage(el.src);
      if (href) {
        parts.push(
          `<image x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" preserveAspectRatio="xMidYMid meet" href="${esc(href)}" xlink:href="${esc(href)}"${tf}/>`,
        );
      }
    } else {
      const L = layoutText(el, o.measure);
      parts.push(
        `<text x="${L.x}" y="${L.baseline}" font-family="${FONTS[el.font].family}" font-weight="${FONTS[el.font].weight}" font-size="${L.size_mm}" letter-spacing="${L.spacing_mm}" fill="${esc(el.color)}"${tf}>${esc(el.text)}</text>`,
      );
    }
  }

  if (o.mode === "proof") {
    const pa = doc.printArea;
    const hair = Math.max(0.15, doc.w_mm / 600);
    // Tint the bleed so the customer sees what will be trimmed away.
    parts.push(
      `<path fill="#000" fill-opacity="0.18" fill-rule="evenodd" d="M${-b} ${-b}h${vbW}v${vbH}h${-vbW}z M0 0v${doc.h_mm}h${doc.w_mm}v${-doc.h_mm}z"/>`,
      `<rect x="0" y="0" width="${doc.w_mm}" height="${doc.h_mm}" fill="none" stroke="#D4006F" stroke-width="${hair}"/>`,
      `<rect x="${pa.x}" y="${pa.y}" width="${pa.w}" height="${pa.h}" fill="none" stroke="#0091C7" stroke-width="${hair}" stroke-dasharray="${hair * 6} ${hair * 4}"/>`,
    );
    if (o.proofLabel) {
      const s = Math.min(doc.w_mm, doc.h_mm) / 9;
      parts.push(
        `<text x="${doc.w_mm / 2}" y="${doc.h_mm / 2}" text-anchor="middle" font-family="IBM Plex Mono" font-size="${s}" fill="#D4006F" fill-opacity="0.22" transform="rotate(-30 ${doc.w_mm / 2} ${doc.h_mm / 2})">${esc(o.proofLabel)}</text>`,
      );
    }
  }
  parts.push("</svg>");
  return parts.join("");
}
