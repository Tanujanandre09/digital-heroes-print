import { z } from "zod";
import { apiUser } from "@/lib/server/auth";
import { notFound, orderFor } from "@/lib/server/access";
import { emails, sendEmail } from "@/lib/server/email";
import { generatePrintFiles, moveStage } from "@/lib/server/engine";
import { supabaseAdmin } from "@/lib/server/supabase";

export const maxDuration = 60;

/** The approval gate: approving the latest pending proof is what unlocks print files. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const order = await orderFor(params.id, auth.session);
  if (!order || order.user_id !== auth.session.id) return notFound(); // only the customer approves their own proof
  const parsed = z.object({ proof_id: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Missing proof." }, { status: 400 });

  const sb = supabaseAdmin();
  const { data: proof } = await sb.from("proofs").select("id, version, status, order_item_id, order_items!inner(order_id)").eq("id", parsed.data.proof_id).maybeSingle();
  if (!proof || (proof.order_items as any).order_id !== order.id) return notFound();
  const { data: latest } = await sb.from("proofs").select("id").eq("order_item_id", proof.order_item_id).order("version", { ascending: false }).limit(1).single();
  if (proof.status !== "pending" || latest?.id !== proof.id)
    return Response.json({ error: "Only the latest pending proof can be approved." }, { status: 409 });

  // Conditional update so a double-tap can't approve twice.
  const { data: done } = await sb.from("proofs").update({ status: "approved" }).eq("id", proof.id).eq("status", "pending").select("id").maybeSingle();
  if (!done) return Response.json({ error: "This proof was already actioned." }, { status: 409 });
  await sb.from("proof_events").insert({ proof_id: proof.id, actor_id: auth.session.id, action: "approved" });
  const m = emails.proofApproved(order.number, proof.version);
  await sendEmail(auth.session.email, m.subject, m.text);

  // Move to production only when every item on the order is approved.
  const { data: items } = await sb.from("order_items").select("id, proofs(status)").eq("order_id", order.id);
  const allApproved = (items ?? []).every((i: any) => i.proofs.some((p: any) => p.status === "approved"));
  if (allApproved) {
    await moveStage(order.id, "production", auth.session.id, `Proof v${proof.version} approved`);
    try {
      await generatePrintFiles(order.id);
    } catch (e) {
      console.error("[print-files] generation failed; staff can regenerate from the order", e);
    }
  }
  return Response.json({ ok: true });
}
