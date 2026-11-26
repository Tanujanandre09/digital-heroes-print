import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase";

export type Session = { id: string; email: string; role: "customer" | "admin"; full_name: string | null };

export async function getSession(): Promise<Session | null> {
  const sb = supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await sb.from("profiles").select("role, full_name, email").eq("id", data.user.id).single();
  return {
    id: data.user.id,
    email: profile?.email ?? data.user.email ?? "",
    role: (profile?.role as Session["role"]) ?? "customer",
    full_name: profile?.full_name ?? null,
  };
}

export async function requireUser(next = "/dashboard") {
  const s = await getSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(next)}`);
  return s;
}

export async function requireAdmin() {
  const s = await requireUser("/admin");
  if (s.role !== "admin") redirect("/dashboard");
  return s;
}

/** For API routes: returns the session or a ready-made error response. */
export async function apiUser(opts: { admin?: boolean } = {}) {
  const s = await getSession();
  if (!s) return { error: Response.json({ error: "Sign in to continue." }, { status: 401 }) } as const;
  if (opts.admin && s.role !== "admin")
    return { error: Response.json({ error: "Administrator access required." }, { status: 403 }) } as const;
  return { session: s } as const;
}
