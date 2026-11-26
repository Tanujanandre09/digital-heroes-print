import { quote, VAT_RATE } from "@/lib/pricing";
import { apiUser } from "@/lib/server/auth";
import { notFound, orderFor } from "@/lib/server/access";
import { startPayment } from "@/lib/server/orders";
import { supabaseAdmin } from "@/lib/server/supabase";
import type { Config, Product } from "@/lib/types";

export const maxDuration = 60;

/**
 * One-click reorder: same configuration, same approved artwork, today's price.
 * The new order's proof is created already approved (logged as auto_approved),
 * so it goes straight to production after payment.
 */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const src = await orderFor(params.id, auth.session);
  if (!src || src.user_id !== auth.session.id) return notFound();
  const sb = supabaseAdmin();
  const { data: items } = await sb.from("order_items").select("*, products(*), proofs(status, version, design_snapshot)").eq("order_id", src.id);

  const lines = [];
  for (const it of items ?? []) {
    const approved = (it.proofs as any[]).filter((p) => p.status === "approved").sort((a, b) => b.version - a.version)[0];
    if (!approved) return Response.json({ error: "Only orders with approved artwork can be reordered." }, { status: 409 });
    const p = it.products as Product;
    if (!p.active) return Response.json({ error: `${p.name} is no longer available.` }, { status: 409 });
    const q = quote(p, it.config as Config, VAT_RATE);
    if (!q.ok) return Response.json({ error: q.errors.join(" ") }, { status: 409 });
    lines.push({ it, q, snapshot: approved.design_snapshot });
  }
  if (!lines.length) return notFound();

  const subtotal = lines.reduce((s, l) => s + l.q.subtotal, 0);
  const vat = lines.reduce((s, l) => s + l.q.vat, 0);
  const { data: order } = await sb.from("orders").insert({
    user_id: auth.session.id, stage: "quote", currency: src.currency, reorder_of: src.id,
    subtotal_pence: subtotal, vat_pence: vat, total_pence: subtotal + vat, vat_rate: VAT_RATE,
  }).select("id").single();
  if (!order) return Response.json({ error: "Could not create the reorder." }, { status: 500 });
  await sb.from("stage_events").insert({ order_id: order.id, to_stage: "quote", actor_id: auth.session.id, note: `Reorder of DH${src.number}` });
  await sb.from("order_items").insert(lines.map(({ it, q, snapshot }) => ({
    order_id: order.id, product_id: it.product_id, design_id: it.design_id, config: it.config, quantity: it.quantity,
    unit_pence: q.unit, discount_pct: q.discount_pct, line_pence: q.subtotal, price_breakdown: q,
    kind: it.kind, artwork: snapshot, preapproved: true, upload_path: it.upload_path, upload_meta: it.upload_meta,
    csv_path: it.csv_path, csv_rows: it.csv_rows,
  })));
  return Response.json({ url: await startPayment(order.id), order_id: order.id });
}
