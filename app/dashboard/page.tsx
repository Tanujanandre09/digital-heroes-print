import Link from "next/link";
import { Action } from "@/components/Action";
import { StagePill } from "@/components/Stage";
import { money } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import { previewSvg } from "@/lib/server/catalogue";
import { supabaseServer } from "@/lib/server/supabase";
import type { DesignDoc, Stage } from "@/lib/types";

export const metadata = { title: "My orders" };
export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const s = await requireUser();
  const sb = supabaseServer(); // RLS limits every query below to this customer's rows
  const [{ data: profile }, { data: orders }, { data: designs }] = await Promise.all([
    sb.from("profiles").select("*").eq("id", s.id).single(),
    sb.from("orders").select("id, number, stage, paid, total_pence, created_at, files_ready, order_items(quantity, config, products(name), proofs(id, version, status))").eq("user_id", s.id)
.order("created_at", { ascending: false }),
    sb.from("designs").select("id, name, config, design, kind, updated_at, products(name, slug, materials)").eq("user_id", s.id)
.order("updated_at", { ascending: false }).limit(12),
  ]);

  const activeProofs = (orders ?? []).flatMap((o: any) =>
    o.order_items.flatMap((it: any) => {
      const latest = [...it.proofs].sort((a: any, b: any) => b.version - a.version)[0];
      return latest && (latest.status === "pending" || latest.status === "changes_requested") ? [{ o, it, latest }] : [];
    }),
  );
  const missing = [!profile?.full_name && "your name", !profile?.phone && "a phone number"].filter(Boolean);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 md:pt-12">
      <h1 className="text-3xl font-extrabold sm:text-4xl">Hello{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className="panel lg:col-span-2" aria-labelledby="proofs">
          <h2 id="proofs" className="text-lg font-bold">Proofs waiting for you</h2>
          {activeProofs.length ? (
            <ul className="mt-4 divide-y divide-rule">
              {activeProofs.map(({ o, it, latest }) => (
                <li key={latest.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold">DH{o.number}: {it.products.name}</p>
                    <p className="text-sm text-slate">
                      Proof v{latest.version} · {latest.status === "pending" ? "ready to review" : "changes requested, revision needed"}
                    </p>
                  </div>
                  <Link className="btn-primary btn-sm" href={`/dashboard/orders/${o.id}`}>{latest.status === "pending" ? "Review proof" : "Revise artwork"}</Link>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-slate">Nothing to approve right now.</p>}
        </section>

        <section className="panel" aria-labelledby="acct">
          <h2 id="acct" className="text-lg font-bold">Account</h2>
          <dl className="mt-3 space-y-1 text-sm">
            <div><dt className="inline text-slate">Email: </dt><dd className="inline">{profile?.email}</dd></div>
            {profile?.company && <div><dt className="inline text-slate">Company: </dt><dd className="inline">{profile.company}</dd></div>}
            <div><dt className="inline text-slate">Orders: </dt><dd className="inline">{orders?.length ?? 0}</dd></div>
          </dl>
          <p className="mt-3 text-sm">{missing.length ? `Add ${missing.join(" and ")} so we can reach you about a job.` : "Profile complete."}</p>
          <Link href="/dashboard/profile" className="btn-ghost btn-sm mt-4">Edit profile</Link>
        </section>
      </div>

      <section className="panel mt-6" aria-labelledby="orders">
        <h2 id="orders" className="text-lg font-bold">Order history</h2>
        {orders?.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-slate">
                <tr><th className="py-2 font-medium">Order</th><th className="font-medium">Item</th><th className="font-medium">Placed</th><th className="font-medium">Status</th><th className="text-right font-medium">Total</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {orders.map((o: any) => {
                  const it = o.order_items[0];
                  const approved = o.order_items.every((i: any) => i.proofs.some((p: any) => p.status === "approved"));
                  return (
                    <tr key={o.id}>
                      <td className="py-3"><Link className="font-semibold underline" href={`/dashboard/orders/${o.id}`}>DH{o.number}</Link></td>
                      <td>{it?.products?.name} × {it?.quantity?.toLocaleString()}</td>
                      <td className="tabular">{new Date(o.created_at).toLocaleDateString("en-GB")}</td>
                      <td><StagePill stage={o.stage as Stage} /></td>
                      <td className="text-right tabular">{money(o.total_pence)}</td>
                      <td className="whitespace-nowrap pl-3 text-right">
                        {o.paid && <a className="mr-3 text-slate underline" href={`/api/orders/${o.id}/invoice`}>Invoice</a>}
                        {approved && o.paid && <Action endpoint={`/api/orders/${o.id}/reorder`} label="Reorder" busyLabel="Reordering" className="btn-ghost btn-sm" confirm={`Reorder DH${o.number} with the same approved artwork at today's price?`} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate">No orders yet. <Link className="underline" href="/#products">Pick a product</Link> to price your first job.</p>
        )}
      </section>

      <section className="mt-6" aria-labelledby="designs">
        <h2 id="designs" className="text-lg font-bold">Saved designs</h2>
        {designs?.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {designs.map((d: any) => {
              const c = d.config;
              const mat = d.products.materials.find((m: any) => m.id === c.material)?.name ?? c.material;
              return (
                <article key={d.id} className="panel flex flex-col !p-4">
                  <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-stock p-3">
                    <div className="w-full" dangerouslySetInnerHTML={{ __html: previewSvg(d.design as DesignDoc) }} />
                  </div>
                  <h3 className="mt-3 truncate font-semibold">{d.name}</h3>
                  <p className="text-xs text-slate">{d.products.name}</p>
                  <p className="mt-1 flex-1 text-xs text-slate tabular">{c.w_mm} × {c.h_mm} mm, {mat}, {c.quantity.toLocaleString()} pcs{d.kind === "upload" ? ", uploaded file" : ""}</p>
                  <Link className="btn-ghost btn-sm mt-3" href={`/design/${d.products.slug}?design=${d.id}`}>Open and order</Link>
                </article>
              );
            })}
          </div>
        ) : <p className="mt-3 text-sm text-slate">Designs you save in the designer appear here for reuse.</p>}
      </section>
    </div>
  );
}
