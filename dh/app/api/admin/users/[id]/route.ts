import { z } from "zod";
import { apiUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabase";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser({ admin: true });
  if ("error" in auth) return auth.error;
  const parsed = z.object({ role: z.enum(["customer", "admin"]) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Unknown role." }, { status: 400 });
  if (params.id === auth.session.id && parsed.data.role !== "admin")
    return Response.json({ error: "You can't remove your own admin access." }, { status: 409 });
  await supabaseAdmin().from("profiles").update({ role: parsed.data.role }).eq("id", params.id);
  return Response.json({ ok: true });
}
