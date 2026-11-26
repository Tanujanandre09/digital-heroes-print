import { apiUser } from "@/lib/server/auth";
import { signed } from "@/lib/server/engine";
import { supabaseAdmin } from "@/lib/server/supabase";

/** Admin-only download: redirects to a 5-minute signed URL for a production file. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser({ admin: true });
  if ("error" in auth) return auth.error;
  const { data: f } = await supabaseAdmin().from("print_files").select("path").eq("id", params.id).maybeSingle();
  if (!f) return Response.json({ error: "File not found." }, { status: 404 });
  const url = await signed("production", f.path, 300, f.path.split("/").pop());
  return url ? Response.redirect(url, 302) : Response.json({ error: "File missing from storage." }, { status: 404 });
}
