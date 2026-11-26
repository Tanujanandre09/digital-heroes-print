"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/client/supabase";

export function ProfileForm({ id, initial, email }: { id: string; initial: { full_name: string; company: string; phone: string }; email: string }) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();
  async function save(e: React.FormEvent) {
    e.preventDefault();
    // RLS allows updating only your own row; the role column is protected by a trigger.
    const { error } = await supabaseBrowser().from("profiles").update(v).eq("id", id);
    setMsg(error ? error.message : "Profile saved.");
    router.refresh();
  }
  return (
    <form onSubmit={save} className="panel space-y-4">
      <h1 className="text-2xl font-bold">Profile</h1>
      <p className="text-sm text-slate">Signed in as {email}</p>
      {(["full_name", "company", "phone"] as const).map((k) => (
        <label key={k} className="block"><span className="label">{{ full_name: "Full name", company: "Company (optional)", phone: "Phone" }[k]}</span>
          <input className="field" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} autoComplete={k === "full_name" ? "name" : k === "phone" ? "tel" : "organization"} />
        </label>
      ))}
      {msg && <p role="status" className="text-sm">{msg}</p>}
      <button className="btn-primary">Save profile</button>
    </form>
  );
}
