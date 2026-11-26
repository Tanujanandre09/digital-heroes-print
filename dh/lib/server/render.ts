import "server-only";
import { Resvg } from "@resvg/resvg-js";
import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { docToSvg, layoutText } from "../svg";
import type { DesignDoc, FontId } from "../types";
import { fontBytes, fontFiles, measureFor } from "./fonts";

const MM_TO_PT = 72 / 25.4;

/** Image sources resolved to bytes before rendering (storage download or data URI). */
export type ImageBank = Map<string, { bytes: Uint8Array; mime: string }>;

const dataUri = (i: { bytes: Uint8Array; mime: string }) => `data:${i.mime};base64,${Buffer.from(i.bytes).toString("base64")}`;

export function renderSvg(doc: DesignDoc, images: ImageBank, mode: "print" | "proof", opts: { label?: string; px?: number } = {}) {
  return docToSvg(doc, {
    mode,
    proofLabel: opts.label,
    pxWidth: opts.px,
    measure: measureFor,
    resolveImage: (src) => (images.get(src) ? dataUri(images.get(src)!) : undefined),
  });
}

export function svgToPng(svg: string, widthPx: number): Buffer {
  const r = new Resvg(svg, {
    fitTo: { mode: "width", value: Math.round(widthPx) },
    font: { fontFiles: fontFiles(), loadSystemFonts: false, defaultFontFamily: "Lato" },
  });
  return r.render().asPng();
}

/** Production PNG at the product's DPI, bleed included. Capped so a huge board cannot exhaust memory. */
export function renderPrintPng(doc: DesignDoc, images: ImageBank, dpi: number) {
  const px = Math.min(12000, ((doc.w_mm + 2 * doc.bleed_mm) / 25.4) * dpi);
  return svgToPng(renderSvg(doc, images, "print", { px }), px);
}

export function renderProofPng(doc: DesignDoc, images: ImageBank, label: string) {
  const ratio = (doc.w_mm + 2 * doc.bleed_mm) / (doc.h_mm + 2 * doc.bleed_mm);
  const px = Math.round(ratio >= 1 ? 1600 : 1600 * ratio);
  return svgToPng(renderSvg(doc, images, "proof", { label, px }), px);
}

function hex(c: string) {
  const m = c.replace("#", "");
  const full = m.length === 3 ? m.split("").map((x) => x + x).join("") : m.padEnd(6, "0");
  const n = parseInt(full.slice(0, 6), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/**
 * Draws one design onto a PDF page as vector artwork. The page media box
 * includes bleed; TrimBox and BleedBox are set so prepress software knows
 * where to cut.
 */
async function drawDoc(pdf: PDFDocument, doc: DesignDoc, images: ImageBank, dpi: number, cache: Map<string, any>) {
  const b = doc.bleed_mm;
  const W = (doc.w_mm + 2 * b) * MM_TO_PT, H = (doc.h_mm + 2 * b) * MM_TO_PT;
  const page: PDFPage = pdf.addPage([W, H]);
  page.setBleedBox(0, 0, W, H);
  page.setTrimBox(b * MM_TO_PT, b * MM_TO_PT, doc.w_mm * MM_TO_PT, doc.h_mm * MM_TO_PT);

  // SVG mm (origin at trim top-left, y down) -> PDF points (origin bottom-left, y up).
  const P = (x: number, y: number) => ({ x: (x + b) * MM_TO_PT, y: H - (y + b) * MM_TO_PT });
  // A point given in an element's local frame (offset from its centre), rotated clockwise by `rot`.
  const local = (cx: number, cy: number, rot: number, lx: number, ly: number) => {
    const r = (rot * Math.PI) / 180;
    return P(cx + lx * Math.cos(r) - ly * Math.sin(r), cy + lx * Math.sin(r) + ly * Math.cos(r));
  };

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: hex(doc.background) });

  for (const el of doc.elements) {
    const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    const bl = local(cx, cy, el.rotation, -el.w / 2, el.h / 2); // bottom-left corner
    const rotate = degrees(-el.rotation);

    if (el.type === "rect") {
      page.drawRectangle({ ...bl, width: el.w * MM_TO_PT, height: el.h * MM_TO_PT, color: hex(el.fill), rotate });
    } else if (el.type === "image") {
      const src = images.get(el.src);
      if (!src) continue;
      let img: PDFImage = cache.get(el.src);
      if (!img) {
        if (src.mime === "image/png") img = await pdf.embedPng(src.bytes);
        else if (src.mime === "image/jpeg") img = await pdf.embedJpg(src.bytes);
        else if (src.mime === "image/svg+xml") {
          // Vector logos are rasterised at the product DPI for the PDF; the PNG output keeps them sharp too.
          const png = new Resvg(Buffer.from(src.bytes), { fitTo: { mode: "width", value: Math.round((el.w / 25.4) * dpi) } }).render().asPng();
          img = await pdf.embedPng(png);
        } else continue;
        cache.set(el.src, img);
      }
      // Fit inside the box preserving aspect ratio, as the SVG renderer does.
      const s = Math.min(el.w / img.width, el.h / img.height);
      const iw = img.width * s, ih = img.height * s;
      const o = local(cx, cy, el.rotation, -iw / 2, ih / 2);
      page.drawImage(img, { ...o, width: iw * MM_TO_PT, height: ih * MM_TO_PT, rotate });
    } else if (el.text) {
      let font: PDFFont = cache.get(`font:${el.font}`);
      if (!font) {
        font = await pdf.embedFont(fontBytes(el.font as FontId), { subset: true });
        cache.set(`font:${el.font}`, font);
      }
      const L = layoutText(el, measureFor);
      const m = measureFor(el.font);
      const chars = [...el.text];
      let prefix = "";
      chars.forEach((ch, i) => {
        const adv = m(prefix, L.size_pt) + i * L.spacing_mm;
        const o = local(cx, cy, el.rotation, L.x - cx + adv, L.baseline - cy);
        page.drawText(ch, { ...o, size: L.size_pt, font, color: hex(el.color), rotate });
        prefix += ch;
      });
    }
  }
}

export async function renderPdf(docs: DesignDoc[], images: ImageBank, dpi: number, title: string) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit as any);
  pdf.setTitle(title);
  pdf.setProducer("Digital Heroes Print Engine");
  const cache = new Map<string, any>();
  for (const d of docs) await drawDoc(pdf, d, images, dpi, cache);
  return Buffer.from(await pdf.save());
}
