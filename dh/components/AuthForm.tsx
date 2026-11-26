"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/client/supabase";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const sp = useSearchParams();
  const next = safeNext(sp.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(sp.get("error"));
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const sb = supabaseBrowser();
    if (mode === "login") {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) setError(error.message === "Invalid login credentials" ? "That email and password don't match an account." : error.message);
      else { router.push(next); router.refresh(); }
    } else {
      const { data, error } = await sb.auth.signUp({
        email, password,
        options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (error) setError(error.message);
      else if (data.session) { router.push(next); router.refresh(); }
      else setSent(true);
    }
    setBusy(false);
  }

  if (sent)
    return (
      <div className="panel">
        <h1 className="text-2xl font-bold">Check your email</h1>
        <p className="mt-2 text-slate">We sent a confirmation link to {email}. Open it on this device to continue.</p>
      </div>
    );

  return (
    <form onSubmit={submit} className="panel space-y-4" noValidate>
      <h1 className="text-2xl font-bold">{mode === "login" ? "Sign in" : "Create your account"}</h1>
      {mode === "signup" && (
        <label className="block"><span className="label">Full name</span>
          <input className="field" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      )}
      <label className="block"><span className="label">Email</span>
        <input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block"><span className="label">Password</span>
        <input className="field" type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} required
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {mode === "signup" && <span className="mt-1 block text-xs text-slate">At least 8 characters.</span>}
      </label>
      {error && <p role="alert" className="text-sm text-magenta-dark">{error}</p>}
      <button className="btn-primary w-full" disabled={busy || !email || password.length < (mode === "signup" ? 8 : 1)}>
        {busy ? "One moment" : mode === "login" ? "Sign in" : "Create account"}
      </button>
      <p className="text-sm text-slate">
        {mode === "login" ? "New here? " : "Already have an account? "}
        <Link className="font-semibold text-ink underline" href={`/${mode === "login" ? "signup" : "login"}?next=${encodeURIComponent(next)}`}>
          {mode === "login" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}

/** Only allow same-site relative redirects. */
export function safeNext(n: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}
