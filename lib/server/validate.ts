import "server-only";
import { z } from "zod";
import { FONTS } from "../types";

const num = z.number().finite();
const color = z.string().regex(/^#[0-9a-fA-F]{3,8}$/);
const base = { id: z.string().max(40), x: num, y: num, w: num.positive(), h: num.positive(), rotation: num.min(-360).max(360), locked: z.boolean().optional() };

export const docSchema = z.object({
  w_mm: num.positive(),
  h_mm: num.positive(),
  bleed_mm: num.min(0),
  printArea: z.object({ x: num, y: num, w: num.positive(), h: num.positive() }),
  background: color,
  elements: z.array(z.discriminatedUnion("type", [
    z.object({
      ...base, type: z.literal("text"), text: z.string().max(500), key: z.string().max(40).optional(),
      font: z.enum(Object.keys(FONTS) as [keyof typeof FONTS]), color, align: z.enum(["left", "center", "right"]),
      fit: z.object({ max_pt: num.min(1).max(2000), min_pt: num.min(1).max(2000), tracking: num, min_tracking: num.min(-300).max(0), shrink_to_fit: z.boolean() }),
    }),
    z.object({ ...base, type: z.literal("image"), src: z.string().max(300), mime: z.enum(["image/png", "image/jpeg", "image/svg+xml"]) }),
    z.object({ ...base, type: z.literal("rect"), fill: color, radius: num.min(0).optional() }),
  ])).max(200),
});

export const configSchema = z.object({
  w_mm: num.positive(), h_mm: num.positive(), material: z.string().max(60),
  orientation: z.enum(["portrait", "landscape"]), quantity: z.number().int().positive(),
});

/** Uploaded files must sit in the caller's own storage folder. */
export const ownsPath = (userId: string, path: string) => path.startsWith(`${userId}/`) && !path.includes("..");
