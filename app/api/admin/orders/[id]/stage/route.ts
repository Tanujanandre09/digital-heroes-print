import { z } from "zod";
import { apiUser } from "@/lib/server/auth";
import { moveStage } from "@/lib/server/engine";
import { supabaseAdmin } from "@/lib/server/supabase";

const body = z.object({ to: z.enum(["quote", "order", "artwork", "proof", "production", "completed", "cancelled"]), note: z.string().max(500).optional() });

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser({ admin: true });
  if ("error" in auth) return auth.error;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Unknown stage." }, { status: 400 });
  const { data: o } = await supabaseAdmin().from("orders").select("id, paid, files_ready").eq("id", params.id).maybeSingle();
  if (!o) return Response.json({ error: "Order not found." }, { status: 404 });
  // Guard rails: nothing reaches production without payment and unlocked files.
  if (["production", "completed"].includes(parsed.data.to) && !o.files_ready)
    return Response.json({ error: "Print files are still locked. The customer must approve a proof first." }, { status: 409 });
  if (parsed.data.to !== "cancelled" && parsed.data.to !== "quote" && !o.paid)
    return Response.json({ error: "This order hasn't been paid." }, { status: 409 });
  await moveStage(o.id, parsed.data.to, auth.session.id, parsed.data.note);
  return Response.json({ ok: true });
}
