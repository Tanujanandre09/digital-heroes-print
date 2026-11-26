import Link from "next/link";
import { notFound } from "next/navigation";
import { Action, ChangeRequest } from "@/components/Action";
import { StagePill, StageTrack } from "@/components/Stage";
import { money } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import { signed } from "@/lib/server/engine";
import { verifyStripeReturn } from "@/lib/server/orders";
import { supabaseServer } from "@/lib/server/supabase";
import type { Stage } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params, searchParams }: { params: { id: string }; searchParams: Record<string, string> }) {
  const s = await requireUser(`/dashboard/orders/${params.id}`);
  if (searchParams.session_id) await verifyStripeReturn(params.id, searchParams.session_id).catch(console.error);
  const sb = supabaseServer();
  const { data: o } = await sb.from("orders")
    .select("*, order_items(*, products(name, slug, supports_csv), proofs(*, proof_events(action, note, created_at, profiles(full_name, email))))")
    .eq("id", params.id).maybeSingle();
  if (!o) notFound(); // RLS: another customer's order is simply not found
  const isOwner = o.user_id === s.id;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-8 sm:px-6 md:pt-12">
      <Link href="/dashboard" className="text-sm text-slate underline">All orders</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Order DH{o.number}</h1>
        <StagePill stage={o.stage as Stage} />
      </div>
      {searchParams.paid && <p className="mt-3 rounded-lg bg-ok/10 px-4 py-2 text-sm text-ok">Payment received. Your first proof is below.</p>}
      {searchParams.cancelled && <p className="mt-3 rounded-lg bg-yellow/30 px-4 py-2 text-sm">Payment was cancelled. Your order is saved; pay when you're ready.</p>}
      <div className="mt-6"><StageTrack stage={o.stage as Stage} /></div>

      {!o.paid && isOwner && (
        <div className="panel mt-6 flex flex-wrap items-center justify-between gap-3">
          <p>This order is waiting for payment of <strong className="tabular">{money(o.total_pence)}</strong>.</p>
          <Action endpoint={`/api/orders/${o.id}/pay`} label="Pay now" busyLabel="Opening checkout" />
        </div>
      )}

      {await Promise.all(o.order_items.map(async (it: any) => {
        const proofs = [...it.proofs].sort((a: any, b: any) => b.version - a.version);
        const latest = proofs[0];
        const preview = latest?.preview_path ? await signed("proofs", latest.preview_path, 3600) : null;
        const c = it.config;
        return (
          <section key={it.id} className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="panel">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold">{latest ? `Proof v${latest.version}` : "Proof"}</h2>
                {latest && <span className="text-sm text-slate">{latest.status === "pending" ? "Waiting for your approval" : latest.status.replace("_", " ")}</span>}
              </div>
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt={`Proof version ${latest.version}`} className="mt-4 w-full rounded-lg bg-stock" />
              ) : <p className="mt-4 text-sm text-slate">{o.paid ? "Your proof is being prepared." : "A proof is created as soon as payment is received."}</p>}
              {it.csv_rows && <p className="mt-2 text-xs text-slate">Showing row 1 of {it.csv_rows} from your spreadsheet. Every row is set with the same fitting rules.</p>}
              {latest?.status === "pending" && isOwner && (
                <div className="mt-5 flex flex-wrap gap-3">
                  <Action endpoint={`/api/orders/${o.id}/approve`} body={{ proof_id: latest.id }} label={`Approve v${latest.version} for print`} busyLabel="Approving"
                    confirm="Approving locks this artwork and sends it to production. Continue?" />
                  <ChangeRequest orderId={o.id} proofId={latest.id} />
                </div>
              )}
              {latest?.status === "changes_requested" && isOwner && it.kind === "designer" && (
                <Link className="btn-primary mt-5" href={`/design/${it.products.slug}?order=${o.id}&item=${it.id}`}>Revise artwork</Link>
              )}
              {latest?.status === "changes_requested" && it.kind === "upload" && (
                <p className="mt-5 text-sm">Our prepress team will send a revised proof for your uploaded file.</p>
              )}
            </div>

            <div className="space-y-6">
              <div className="panel">
                <h2 className="text-lg font-bold">{it.products.name}</h2>
                <dl className="mt-3 space-y-1 text-sm tabular">
                  <div className="flex justify-between"><dt className="text-slate">Size</dt><dd>{c.w_mm} × {c.h_mm} mm, {c.orientation}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate">Quantity</dt><dd>{it.quantity.toLocaleString()}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate">Per item</dt><dd>{money(Math.round(it.unit_pence * (1 + o.vat_rate / 100)))}{Number(it.discount_pct) ? ` (${it.discount_pct}% off)` : ""}</dd></div>
                  <div className="flex justify-between border-t border-rule pt-2 font-semibold"><dt>Total inc. VAT</dt><dd>{money(o.total_pence)}</dd></div>
                </dl>
                {o.paid && <a className="btn-ghost btn-sm mt-4" href={`/api/orders/${o.id}/invoice`}>Download invoice</a>}
              </div>
              <div className="panel">
                <h2 className="text-lg font-bold">Proof history</h2>
                <ol className="mt-3 space-y-3 text-sm">
                  {proofs.map((p: any) => (
                    <li key={p.id}>
                      <p className="font-semibold">v{p.version} <span className="font-normal text-slate">· {p.status.replace("_", " ")}</span></p>
                      <ul className="mt-1 space-y-0.5 text-slate">
                        {[...p.proof_events].sort((a: any, b: any) => a.created_at.localeCompare(b.created_at)).map((e: any, i: number) => (
                          <li key={i}>
                            {e.action.replace("_", " ")} {e.profiles ? `by ${e.profiles.full_name || e.profiles.email}` : ""} on {new Date(e.created_at).toLocaleString("en-GB")}
                            {e.note && <span className="block text-ink">“{e.note}”</span>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                  {!proofs.length && <li className="text-slate">No proofs yet.</li>}
                </ol>
              </div>
            </div>
          </section>
        );
      }))}

      {o.paid && isOwner && o.order_items.every((it: any) => it.proofs.some((p: any) => p.status === "approved")) && (
        <div className="panel mt-6 flex flex-wrap items-center justify-between gap-3">
          <p>Need the same again? Reorder uses this approved artwork at today's price.</p>
          <Action endpoint={`/api/orders/${o.id}/reorder`} label="Reorder in one click" busyLabel="Reordering" />
        </div>
      )}
    </div>
  );
}
