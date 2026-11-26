import { money } from "@/lib/pricing";
import { supabaseAdmin } from "@/lib/server/supabase";
import { PIPELINE } from "@/lib/types";

export const metadata = { title: "Reports" };

export default async function Reports({ searchParams }: { searchParams: { days?: string } }) {
  const days = Math.min(365, Math.max(1, Number(searchParams.days) || 30));
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const sb = supabaseAdmin();
  const [{ data: orders }, { data: divisions }] = await Promise.all([
    sb.from("orders").select("stage, paid, total_pence, subtotal_pence, created_at, order_items(quantity, line_pence, products(division_id))").gte("created_at", since),
    sb.from("divisions").select("id, name").order("sort_order"),
  ]);
  const paid = (orders ?? []).filter((o) => o.paid);
  const revenue = paid.reduce((s, o) => s + o.total_pence, 0);
  const net = paid.reduce((s, o) => s + o.subtotal_pence, 0);
  const byDiv = (divisions ?? []).map((d) => {
    const lines = paid.flatMap((o: any) => o.order_items).filter((i: any) => i.products?.division_id === d.id);
    return { name: d.name, jobs: lines.length, units: lines.reduce((s: number, i: any) => s + i.quantity, 0), net: lines.reduce((s: number, i: any) => s + i.line_pence, 0) };
  });
  const maxNet = Math.max(1, ...byDiv.map((d) => d.net));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-extrabold">Reports</h1>
        <form className="flex gap-2" method="get">
          <select name="days" defaultValue={String(days)} className="field w-auto" aria-label="Period">
            {[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}
          </select>
          <button className="btn-ghost">Apply</button>
        </form>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-4">
        {[["Orders placed", String(orders?.length ?? 0)], ["Paid orders", String(paid.length)], ["Revenue inc. VAT", money(revenue)], ["Net revenue", money(net)]].map(([k, v]) => (
          <div key={k} className="panel"><p className="text-sm text-slate">{k}</p><p className="mt-1 font-display text-2xl font-bold tabular">{v}</p></div>
        ))}
      </div>
      <section className="panel mt-6">
        <h2 className="text-lg font-bold">Throughput by product family</h2>
        <table className="mt-4 w-full text-sm tabular">
          <thead className="text-left text-slate"><tr><th className="py-1 font-medium">Family</th><th className="font-medium">Jobs</th><th className="font-medium">Units</th><th className="font-medium">Net</th><th className="w-1/3" /></tr></thead>
          <tbody className="divide-y divide-rule">
            {byDiv.map((d) => (
              <tr key={d.name}>
                <td className="py-2">{d.name}</td><td>{d.jobs}</td><td>{d.units.toLocaleString()}</td><td>{money(d.net)}</td>
                <td><div className="h-2 rounded-full bg-magenta" style={{ width: `${(d.net / maxNet) * 100}%` }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="panel mt-6">
        <h2 className="text-lg font-bold">Jobs by stage</h2>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          {PIPELINE.map((s) => <span key={s} className="capitalize">{s}: <strong className="tabular">{(orders ?? []).filter((o) => o.stage === s).length}</strong></span>)}
        </div>
      </section>
      <section className="panel mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Accounting export</h2>
          <p className="text-sm text-slate">Paid orders in Xero's sales-invoice import format.</p>
        </div>
        <a className="btn-primary" href={`/api/admin/export?from=${since.slice(0, 10)}`}>Download Xero CSV</a>
      </section>
    </div>
  );
}
