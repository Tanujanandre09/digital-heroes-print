// Shared domain types. The design document is the contract between the
// in-browser designer, the proof renderer and the print-file engine.

export type FitRules = {
  /** Largest size the text may be set at, in points. */
  max_pt: number;
  /** Smallest size the engine may shrink to before flagging an overflow. */
  min_pt: number;
  /** Default tracking in 1/1000 em. */
  tracking: number;
  /** Tightest tracking allowed when fitting (1/1000 em, usually negative). */
  min_tracking: number;
  shrink_to_fit: boolean;
};

type Base = {
  id: string;
  /** Geometry in millimetres, relative to the trim box's top-left corner. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees clockwise around the element centre. */
  rotation: number;
  locked?: boolean;
};

export type TextEl = Base & {
  type: "text";
  text: string;
  /** Placeholder name for CSV variable-data merge, e.g. "number". */
  key?: string;
  font: FontId;
  color: string;
  align: "left" | "center" | "right";
  fit: FitRules;
};

export type ImageEl = Base & {
  type: "image";
  /** Storage path in the "uploads" bucket, or a data: URI for seed content. */
  src: string;
  mime: string;
};

export type RectEl = Base & { type: "rect"; fill: string; radius?: number };

export type DesignEl = TextEl | ImageEl | RectEl;

export type Box = { x: number; y: number; w: number; h: number };

export type DesignDoc = {
  w_mm: number;
  h_mm: number;
  bleed_mm: number;
  /** Producible zone. Elements may never leave it. */
  printArea: Box;
  background: string;
  elements: DesignEl[];
};

/** Template geometry is stored as fractions (0..1) of the print area so it survives dynamic sizing. */
export type TemplateEl = DesignEl;
export type Template = { id: string; name: string; background: string; elements: TemplateEl[] };

export const FONTS = {
  lato: { family: "Lato", weight: 400, file: "Lato-Regular.ttf", label: "Lato" },
  "lato-bold": { family: "Lato", weight: 700, file: "Lato-Bold.ttf", label: "Lato Bold" },
  bebas: { family: "Bebas Neue", weight: 400, file: "BebasNeue-Regular.ttf", label: "Bebas Neue" },
  archivo: { family: "Archivo Black", weight: 400, file: "ArchivoBlack-Regular.ttf", label: "Archivo Black" },
  dmserif: { family: "DM Serif Display", weight: 400, file: "DMSerifDisplay-Regular.ttf", label: "DM Serif Display" },
  plexmono: { family: "IBM Plex Mono", weight: 400, file: "IBMPlexMono-Regular.ttf", label: "IBM Plex Mono" },
} as const;
export type FontId = keyof typeof FONTS;

export type Material = { id: string; name: string; rate_per_cm2: number };
export type DiscountTier = { min_qty: number; pct: number };
export type SizePreset = { label: string; w_mm: number; h_mm: number };

export type Product = {
  id: string;
  division_id: string;
  slug: string;
  name: string;
  description: string | null;
  active: boolean;
  size_mode: "range" | "presets";
  min_w_mm: number | null;
  max_w_mm: number | null;
  min_h_mm: number | null;
  max_h_mm: number | null;
  default_w_mm: number;
  default_h_mm: number;
  size_presets: SizePreset[];
  materials: Material[];
  base_unit_pence: number;
  min_unit_pence: number;
  setup_pence: number;
  discount_tiers: DiscountTier[];
  min_qty: number;
  max_qty: number;
  bleed_mm: number;
  safe_mm: number;
  dpi: number;
  supports_csv: boolean;
};

export type Config = {
  w_mm: number;
  h_mm: number;
  material: string;
  orientation: "portrait" | "landscape";
  quantity: number;
};

export type Stage = "quote" | "order" | "artwork" | "proof" | "production" | "completed" | "cancelled";
export const PIPELINE: Stage[] = ["quote", "order", "artwork", "proof", "production", "completed"];
