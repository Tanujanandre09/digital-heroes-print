import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/server/supabase";

// Email confirmation lands here; exchange the code for a session, then continue.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/dashboard";
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  if (code) {
    const { error } = await supabaseServer().auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent("That link has expired. Sign in to continue.")}`, url.origin));
  }
  return NextResponse.redirect(new URL(safe, url.origin));
}
