"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** A button that POSTs JSON to an API route, then follows `url` in the response or refreshes. */
export function Action({ endpoint, body, label, busyLabel, className = "btn-primary", confirm: ask }: {
  endpoint: string; body?: unknown; label: string; busyLabel?: string; className?: string; confirm?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    if (ask && !window.confirm(ask)) return;
    setBusy(true);
    setErr(null);
    const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(data.error ?? "Something went wrong."); setBusy(false); return; }
    if (data.url) { window.location.href = data.url; return; }
    setBusy(false);
    router.refresh();
  }
  return (
    <span className="inline-flex flex-col">
      <button className={className} disabled={busy} onClick={go}>{busy ? busyLabel ?? "Working" : label}</button>
      {err && <span role="alert" className="mt-1 text-xs text-magenta-dark">{err}</span>}
    </span>
  );
}

/** Request-changes form: a note is required so the revision has a brief. */
export function ChangeRequest({ orderId, proofId }: { orderId: string; proofId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!open) return <button className="btn-ghost" onClick={() => setOpen(true)}>Request changes</button>;
  async function send() {
    setBusy(true);
    const res = await fetch(`/api/orders/${orderId}/changes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ proof_id: proofId, note }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(d.error ?? "Couldn't send that.");
    router.refresh();
  }
  return (
    <div className="w-full space-y-2">
      <label className="block"><span className="label">What should change?</span>
        <textarea className="field min-h-24" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Make the logo bigger and use our blue #0A3D91" />
      </label>
      {err && <p role="alert" className="text-sm text-magenta-dark">{err}</p>}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy || note.trim().length < 3} onClick={send}>{busy ? "Sending" : "Send change request"}</button>
        <button className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}
