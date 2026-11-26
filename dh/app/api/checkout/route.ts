import { z } from "zod";
import { enforceDoc } from "@/lib/design";
import { orientedSize, quote, VAT_RATE } from "@/lib/pricing";
import { apiUser } from "@/lib/server/auth";
import { loadCsv } from "@/lib/server/engine";
import { startPayment } from "@/lib/server/orders";
import { supabaseAdmin } from "@/lib/server/supabase";
import { configSchema, docSchema, ownsPath } from "@/lib/server/validate";
import type { DesignDoc, Product } from "@/lib/types";

export const maxDuration = 60;

const body = z.object({
  product_id: z.string().uuid(),
  config: configSchema,
  doc: docSchema,
  name: z.string().max(120).default("Untitled design"),
  design_id: z.string().uuid().optional(),
  upload: z.object({ path: z.string(), name: z.string().max(200), meta: z.any().nullable() }).optional(),
  csv_path: z.string().optional(),
});

/** Creates the order from server-side truth: price is recomputed here, never taken from the browser. */
export async function POST(req: Request) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const uid = auth.session.id;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "That design couldn't be read. Refresh and try again." }, { status: 400 });
  const b = parsed.data;
  const sb = supabaseAdmin();

  const { data: product } = await sb.from("products").select("*").eq("id", b.product_id).eq("active", true).single();
  if (!product) return Response.json({ error: "This product is no longer available." }, { status: 404 });
  const p = product as Product;

  const config = { ...b.config };
  let csvRows: number | null = null;
  if (b.csv_path) {
    if (!p.supports_csv || !ownsPath(uid, b.csv_path)) return Response.json({ error: "Spreadsheet not accepted for this product." }, { status: 400 });
    csvRows = (await loadCsv(b.csv_path)).length;
    if (!csvRows) return Response.json({ error: "The spreadsheet has no rows." }, { status: 400 });
    config.quantity = csvRows; // one printed item per row
  }
  if (b.upload) {
    if (!ownsPath(uid, b.upload.path) || !/\.(pdf|ai)$/i.test(b.upload.path)) return Response.json({ error: "Upload not accepted." }, { status: 400 });
  }
  for (const el of b.doc.elements) {
    if (el.type === "image" && !el.src.startsWith("data:") && !ownsPath(uid, el.src)) return Response.json({ error: "An image in this design isn't yours to use." }, { status: 400 });
  }

  const q = quote(p, config, VAT_RATE);
  if (!q.ok) return Response.json({ error: q.errors.join(" ") }, { status: 400 });

  const size = orientedSize(config);
  if (Math.abs(b.doc.w_mm - size.w) > 0.5 || Math.abs(b.doc.h_mm - size.h) > 0.5)
    return Response.json({ error: "The design size doesn't match the chosen size. Re-open the size tab and try again." }, { status: 400 });

  // Re-apply the print-area rule on the server: the browser can't be trusted to have done it.
  const doc: DesignDoc = enforceDoc({ ...(b.doc as DesignDoc), bleed_mm: p.bleed_mm });
  const artwork: DesignDoc = b.upload ? uploadCard(doc, b.upload.name, b.upload.meta) : doc;

  // Keep the design in the account for reuse.
  const designRow = { user_id: uid, product_id: p.id, name: b.name, config, design: doc, kind: b.upload ? "upload" : "designer", upload_path: b.upload?.path ?? null };
  let designId = b.design_id;
  if (designId) {
    const { data: own } = await sb.from("designs").select("id").eq("id", designId).eq("user_id", uid).maybeSingle();
    if (own) await sb.from("designs").update(designRow).eq("id", designId);
    else designId = undefined;
  }
  if (!designId) designId = (await sb.from("designs").insert(designRow).select("id").single()).data?.id;

  const { data: order, error } = await sb.from("orders").insert({
    user_id: uid, stage: "quote", currency: process.env.NEXT_PUBLIC_CURRENCY ?? "GBP",
    subtotal_pence: q.subtotal, vat_pence: q.vat, total_pence: q.total, vat_rate: q.vat_rate,
  }).select("id").single();
  if (error || !order) return Response.json({ error: "Could not create the order." }, { status: 500 });
  await sb.from("stage_events").insert({ order_id: order.id, to_stage: "quote", actor_id: uid });
  await sb.from("order_items").insert({
    order_id: order.id, product_id: p.id, design_id: designId, config, quantity: config.quantity,
    unit_pence: q.unit, discount_pct: q.discount_pct, line_pence: q.subtotal, price_breakdown: q,
    kind: b.upload ? "upload" : "designer", artwork, upload_path: b.upload?.path ?? null, upload_meta: b.upload?.meta ?? null,
    csv_path: b.csv_path ?? null, csv_rows: csvRows,
  });

  try {
    return Response.json({ url: await startPayment(order.id), order_id: order.id });
  } catch (e: any) {
    console.error(e);
    return Response.json({ error: "Payment couldn't be started. Your order is saved; try again from your dashboard.", order_id: order.id }, { status: 502 });
  }
}

/** For PDF/AI uploads the proof is a preflight card; the original file goes to production untouched. */
function uploadCard(doc: DesignDoc, name: string, meta: any): DesignDoc {
  const pa = doc.printArea;
  const fit = (max: number) => ({ max_pt: max, min_pt: 4, tracking: 0, min_tracking: -20, shrink_to_fit: true });
  const lines = [
    `Uploaded file: ${name}`,
    meta ? `${meta.pages} page(s), ${meta.w_mm} × ${meta.h_mm} mm` : "Page size checked by our prepress team",
    `Printed at ${doc.w_mm} × ${doc.h_mm} mm${doc.bleed_mm ? ` + ${doc.bleed_mm} mm bleed` : ""}`,
  ];
  return {
    ...doc, background: "#FFFFFF",
    elements: lines.map((text, i) => ({
      id: `u${i}`, type: "text" as const, text, x: pa.x, y: pa.y + (pa.h / 3) * i, w: pa.w, h: pa.h / 3.5,
      rotation: 0, font: i === 0 ? ("lato-bold" as const) : ("lato" as const), color: "#15181D", align: "center" as const, fit: fit(i === 0 ? 24 : 14),
    })),
  };
}
