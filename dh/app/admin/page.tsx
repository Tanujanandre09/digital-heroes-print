import Link from "next/link";
import { StagePill } from "@/components/Stage";
import { money } from "@/lib/pricing";
import { supabaseAdmin } from "@/lib/server/supabase";
import { PIPELINE, type Stage } from "@/lib/types";

export const metadata = { title: "Production" };

type SP = { stage?: string; q?: string; from?: string; to?: string; product?: string; archive?: string };

/** Searchable job database: filter by stage, customer, date range and product family. */
export default async function Jobs({ searchParams: sp }: { searchParams: SP }) {
  const sb = supabaseAdmin(); // admin role already verified in the layout
  const [{ data: divisions }, { data: counts }] = await Promise.all([
    sb.from("divisions").select("id, name, products(id)").order("sort_order"),
    sb.from("orders").select("stage"),
  ]);

  let q = sb.from("orders")
    .select("id, number, stage, paid, files_ready, total_pence, created_at, profiles!inner(email, full_name, company), order_items!inner(quantity, csv_rows, product_id, products(name, division_id))")
    .order("created_at", { ascending: false }).limit(200);
  if (sp.stage) q = q.eq("stage", sp.stage);
  else if (!sp.archive) q = q.neq("stage", "completed").neq("stage", "cancelled");
  if (sp.from) q = q.gte("created_at", sp.from);
  if (sp.to) q = q.lte("created_at", `${sp.to}T23:59:59`);
  if (sp.product) {
    const ids = (divisions ?? []).find((d: any) => d.id === sp.product)?.products.map((p: any) => p.id) ?? [];
    q = q.in("order_items.product_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  }
  if (sp.q) {
    const term = sp.q.replace(/[%,()]/g, "").trim();
    const num = Number(term.replace(/^DH/i, ""));
    q = Number.isInteger(num) && num > 0
      ? q.eq("number", num)
      : q.or(`email.ilike.%${term}%,full_name.ilike.%${term}%,company.ilike.%${term}%`, { referencedTable: "profiles" });
  }
  const { data: jobs, error } = await q;
  const tally = (s: Stage) => (counts ?? []).filter((c) => c.stage === s).length;

  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {PIPELINE.map((s) => (
          <Link key={s} href={`/admin?stage=${s}`} className={`rounded-xl p-3 ${sp.stage === s ? "bg-ink text-white" : "bg-sheet"}`}>
            <span className="block font-display text-2xl font-bold tabular">{tally(s)}</span>
            <span className="text-xs capitalize">{s}</span>
          </Link>
        ))}
      </div>

      <form className="panel mt-6 grid gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Customer, email or DH number" className="field" aria-label="Search" />
        <select name="stage" defaultValue={sp.stage ?? ""} className="field" aria-label="Stage">
          <option value="">Open jobs</option>
          {[...PIPELINE, "cancelled"].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select name="product" defaultValue={sp.product ?? ""} className="field" aria-label="Product family">
          <option value="">All products</option>
          {(divisions ?? []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <input type="date" name="from" defaultValue={sp.from} className="field" aria-label="From date" />
        <input type="date" name="to" defaultValue={sp.to} className="field" aria-label="To date" />
        <button className="btn-primary">Filter</button>
      </form>
      <p className="mt-3 text-sm text-slate">
        {sp.archive ? <Link className="underline" href="/admin">Show open jobs</Link> : <Link className="underline" href="/admin?archive=1">Include archive (completed and cancelled)</Link>}
      </p>

      <div className="panel mt-4 overflow-x-auto !p-0">
        {error && <p className="p-4 text-magenta-dark">{error.message}</p>}
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-rule text-left text-slate">
            <tr><th className="p-3 font-medium">Job</th><th className="font-medium">Customer</th><th className="font-medium">Product</th><th className="font-medium">Placed</th><th className="font-medium">Stage</th><th className="font-medium">Files</th><th className="p-3 text-right font-medium">Total</th></tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {(jobs ?? []).map((j: any) => {
              const it = j.order_items[0];
              return (
                <tr key={j.id} className="hover:bg-stock/60">
                  <td className="p-3"><Link className="font-semibold underline" href={`/admin/orders/${j.id}`}>DH{j.number}</Link></td>
                  <td>{j.profiles.company || j.profiles.full_name || j.profiles.email}</td>
                  <td>{it?.products?.name} × {it?.quantity?.toLocaleString()}{it?.csv_rows ? " (CSV)" : ""}</td>
                  <td className="tabular">{new Date(j.created_at).toLocaleDateString("en-GB")}</td>
                  <td><StagePill stage={j.stage} /></td>
                  <td>{j.files_ready ? <span className="font-semibold text-ok">Ready</span> : <span className="text-slate">Locked</span>}</td>
                  <td className="p-3 text-right tabular">{money(j.total_pence)}{!j.paid && <span className="block text-xs text-slate">unpaid</span>}</td>
                </tr>
              );
            })}
            {!jobs?.length && <tr><td colSpan={7} className="p-6 text-center text-slate">No jobs match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
