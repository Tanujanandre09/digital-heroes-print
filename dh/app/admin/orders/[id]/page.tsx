import Link from "next/link";
import { notFound } from "next/navigation";
import { Action } from "@/components/Action";
import { StagePill, StageTrack, stageLabel } from "@/components/Stage";
import { money } from "@/lib/pricing";
import { signed } from "@/lib/server/engine";
import { supabaseAdmin } from "@/lib/server/supabase";
import { PIPELINE, type Stage } from "@/lib/types";

export default async function AdminOrder({ params }: { params: { id: string } }) {
  const sb = supabaseAdmin();
  const { data: o } = await sb.from("orders")
    .select("*, profiles(full_name, email, company, phone), order_items(*, products(name, slug, dpi, bleed_mm), proofs(id, version, status, preview_path, created_at, proof_events(action, note, created_at, profiles(full_name, email)))), stage_events(from_stage, to_stage, note, created_at, profiles(full_name, email)), print_files(id, kind, path, bytes, row_index)")
    .eq("id", params.id).maybeSingle();
  if (!o) notFound();
  const stage = o.stage as Stage;
  const at = PIPELINE.indexOf(stage);
  const files = (o.print_files as any[]).filter((f) => f.kind !== "csv-pdf").sort((a, b) => a.path.localeCompare(b.path));
  const rowFiles = (o.print_files as any[]).filter((f) => f.kind === "csv-pdf");
  const hasApproved = (o.order_items as any[]).every((i) => i.proofs.some((p: any) => p.status === "approved"));

  return (
    <div>
      <Link href="/admin" className="text-sm text-slate underline">All jobs</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">DH{o.number}</h1>
        <div className="flex items-center gap-3">
          <StagePill stage={stage} />
          <span className={`text-sm font-semibold ${o.files_ready ? "text-ok" : "text-slate"}`}>{o.files_ready ? "Files ready for production" : "Files locked until proof approval"}</span>
        </div>
      </div>
      <div className="mt-5"><StageTrack stage={stage} /></div>

      <div className="panel mt-6 flex flex-wrap items-center gap-3">
        <span className="text-sm text-slate">Move job to:</span>
        {at > 0 && PIPELINE[at - 1] && <Action endpoint={`/api/admin/orders/${o.id}/stage`} body={{ to: PIPELINE[at - 1] }} label={`Back to ${stageLabel(PIPELINE[at - 1])}`} className="btn-ghost btn-sm" />}
        {at >= 0 && at < PIPELINE.length - 1 && <Action endpoint={`/api/admin/orders/${o.id}/stage`} body={{ to: PIPELINE[at + 1] }} label={stageLabel(PIPELINE[at + 1])} className="btn-primary btn-sm" />}
        {stage !== "cancelled" && stage !== "completed" && <Action endpoint={`/api/admin/orders/${o.id}/stage`} body={{ to: "cancelled" }} label="Cancel job" className="btn-ghost btn-sm" confirm="Cancel this job?" />}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {await Promise.all((o.order_items as any[]).map(async (it) => {
            const proofs = [...it.proofs].sort((a, b) => b.version - a.version);
            const latest = proofs[0];
            const img = latest?.preview_path ? await signed("proofs", latest.preview_path) : null;
            const c = it.config;
            return (
              <section key={it.id} className="panel">
                <h2 className="text-lg font-bold">{it.products.name}</h2>
                <p className="text-sm text-slate tabular">
                  {c.w_mm} × {c.h_mm} mm {c.orientation}, {c.material}, qty {it.quantity.toLocaleString()} · bleed {it.products.bleed_mm} mm · {it.products.dpi} dpi
                  {it.csv_rows ? ` · CSV merge, ${it.csv_rows} rows` : ""}{it.kind === "upload" ? " · customer-supplied file" : ""}{it.preapproved ? " · reorder, artwork pre-approved" : ""}
                </p>
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt={`Proof v${latest.version}`} className="mt-4 w-full rounded-lg bg-stock" />
                )}
                <ol className="mt-4 space-y-2 text-sm">
                  {proofs.map((p) => (
                    <li key={p.id}>
                      <strong>v{p.version}</strong> <span className="text-slate">{p.status.replace("_", " ")}</span>
                      {[...p.proof_events].sort((a: any, b: any) => a.created_at.localeCompare(b.created_at)).map((e: any, i: number) => (
                        <span key={i} className="block pl-4 text-slate">
                          {e.action.replace("_", " ")} by {e.profiles?.full_name || e.profiles?.email || "system"}, {new Date(e.created_at).toLocaleString("en-GB")}
                          {e.note && <span className="block text-ink">“{e.note}”</span>}
                        </span>
                      ))}
                    </li>
                  ))}
                </ol>
              </section>
            );
          }))}
        </div>

        <div className="space-y-6">
          <section className="panel">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Production files</h2>
              <Action endpoint={`/api/admin/orders/${o.id}/files`} label={files.length ? "Regenerate" : "Generate"} busyLabel="Rendering" className="btn-ghost btn-sm" />
            </div>
            {!hasApproved && <p className="mt-2 text-sm text-slate">Locked. Files unlock when the customer approves a proof.</p>}
            <ul className="mt-3 space-y-2 text-sm">
              {files.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 break-all font-mono text-xs">{f.path.split("/").pop()}</span>
                  <a className="btn-ghost btn-sm shrink-0" href={`/api/admin/files/${f.id}`}>Download</a>
                </li>
              ))}
            </ul>
            {rowFiles.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-slate">{rowFiles.length} per-row PDFs</summary>
                <ul className="mt-2 max-h-64 space-y-1 overflow-auto">
                  {rowFiles.sort((a, b) => a.row_index - b.row_index).map((f) => (
                    <li key={f.id}><a className="font-mono text-xs underline" href={`/api/admin/files/${f.id}`}>{f.path.split("/").pop()}</a></li>
                  ))}
                </ul>
              </details>
            )}
            {files.length > 0 && <p className="mt-3 text-xs text-slate">Folder: <span className="font-mono">{files[0].path.split("/")[0]}/</span></p>}
          </section>

          <section className="panel text-sm">
            <h2 className="text-lg font-bold">Customer</h2>
            <p className="mt-2">{o.profiles.full_name}{o.profiles.company ? `, ${o.profiles.company}` : ""}</p>
            <p className="text-slate">{o.profiles.email}{o.profiles.phone ? ` · ${o.profiles.phone}` : ""}</p>
            <dl className="mt-4 space-y-1 tabular">
              <div className="flex justify-between"><dt className="text-slate">Subtotal</dt><dd>{money(o.subtotal_pence)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate">VAT</dt><dd>{money(o.vat_pence)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{money(o.total_pence)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate">Payment</dt><dd>{o.paid ? o.payment_ref : "Unpaid"}</dd></div>
            </dl>
            {o.paid && <a className="btn-ghost btn-sm mt-3" href={`/api/orders/${o.id}/invoice`}>Invoice PDF</a>}
          </section>

          <section className="panel text-sm">
            <h2 className="text-lg font-bold">Timeline</h2>
            <ol className="mt-2 space-y-1.5 text-slate">
              {[...(o.stage_events as any[])].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((e, i) => (
                <li key={i}>{new Date(e.created_at).toLocaleString("en-GB")}: <span className="text-ink">{e.to_stage}</span>{e.profiles ? ` by ${e.profiles.full_name || e.profiles.email}` : ""}{e.note ? `. ${e.note}` : ""}</li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
