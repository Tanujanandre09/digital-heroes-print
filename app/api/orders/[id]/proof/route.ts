import { z } from "zod";
import { apiUser } from "@/lib/server/auth";
import { notFound, orderFor } from "@/lib/server/access";
import { createProof } from "@/lib/server/engine";
import { supabaseAdmin } from "@/lib/server/supabase";
import { docSchema, ownsPath } from "@/lib/server/validate";
import type { DesignDoc } from "@/lib/types";

export const maxDuration = 60;
const body = z.object({ item_id: z.string().uuid(), doc: docSchema });

/** New proof version from revised artwork (customer after a change request, or staff). */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const order = await orderFor(params.id, auth.session);
  if (!order) return notFound();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "That design couldn't be read." }, { status: 400 });
  if (!order.paid) return Response.json({ error: "Pay for this order before requesting proofs." }, { status: 409 });
  if (["production", "completed", "cancelled"].includes(order.stage)) return Response.json({ error: "Artwork is locked once a proof is approved." }, { status: 409 });

  const sb = supabaseAdmin();
  const { data: item } = await sb.from("order_items").select("id, config").eq("id", parsed.data.item_id).eq("order_id", order.id).maybeSingle();
  if (!item) return notFound();
  const { data: approved } = await sb.from("proofs").select("id").eq("order_item_id", item.id).eq("status", "approved").limit(1);
  if (approved?.length) return Response.json({ error: "This item already has an approved proof." }, { status: 409 });

  const doc = parsed.data.doc as DesignDoc;
  for (const el of doc.elements)
    if (el.type === "image" && !el.src.startsWith("data:") && !ownsPath(order.user_id, el.src)) return Response.json({ error: "Image not accepted." }, { status: 400 });

  const proof = await createProof(item.id, doc, auth.session.id);
  return Response.json({ ok: true, version: proof.version });
}
