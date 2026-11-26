import { apiUser } from "@/lib/server/auth";
import { generatePrintFiles } from "@/lib/server/engine";

export const maxDuration = 60;

/** (Re)generate production files. Refuses unless a proof is approved. */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser({ admin: true });
  if ("error" in auth) return auth.error;
  try {
    const r = await generatePrintFiles(params.id);
    return Response.json({ ok: true, files: r.files.length, issues: r.issues.length });
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 409 });
  }
}
