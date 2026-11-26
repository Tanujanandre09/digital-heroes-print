import "server-only";
import fs from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PT_TO_MM, type Measure } from "../fitting";
import { FONTS, type FontId } from "../types";

const dir = path.join(process.cwd(), "public", "fonts");
const bytes = new Map<FontId, Buffer>();
const faces = new Map<FontId, any>();

export function fontBytes(id: FontId): Buffer {
  if (!bytes.has(id)) bytes.set(id, fs.readFileSync(path.join(dir, FONTS[id].file)));
  return bytes.get(id)!;
}

export const fontFiles = () => (Object.keys(FONTS) as FontId[]).map((id) => path.join(dir, FONTS[id].file));

/** Server-side measurement with real glyph advances and kerning. This is the authoritative fit. */
export function measureFor(id: FontId): Measure {
  if (!faces.has(id)) faces.set(id, (fontkit as any).create(fontBytes(id)));
  const f = faces.get(id);
  return (text, sizePt) => {
    if (!text) return 0;
    const run = f.layout(text);
    return (run.advanceWidth / f.unitsPerEm) * sizePt * PT_TO_MM;
  };
}
