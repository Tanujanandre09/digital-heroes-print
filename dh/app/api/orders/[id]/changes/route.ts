import { z } from "zod";
import { apiUser } from "@/lib/server/auth";
import { notFound, orderFor } from "@/lib/server/access";
import { moveStage } from "@/lib/server/engine";
import { supabaseAdmin } from "@/lib/server/supabase";

const body = z.object({ proof_id: z.string().uuid(), note: z.string().trim().min(3, "Tell us what to change.").max(1000) });

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const order = await orderFor(params.id, auth.session);
  if (!order || order.user_id !== auth.session.id) return notFound();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Tell us what to change." }, { status: 400 });

  const sb = supabaseAdmin();
  const { data: proof } = await sb.from("proofs").select("id, status, order_items!inner(order_id)").eq("id", parsed.data.proof_id).maybeSingle();
  if (!proof || (proof.order_items as any).order_id !== order.id) return notFound();
  const { data: done } = await sb.from("proofs").update({ status: "changes_requested" }).eq("id", proof.id).eq("status", "pending").select("id").maybeSingle();
  if (!done) return Response.json({ error: "Only a pending proof can be changed." }, { status: 409 });
  await sb.from("proof_events").insert({ proof_id: proof.id, actor_id: auth.session.id, action: "changes_requested", note: parsed.data.note });
  await moveStage(order.id, "artwork", auth.session.id, parsed.data.note);
  return Response.json({ ok: true });
}
