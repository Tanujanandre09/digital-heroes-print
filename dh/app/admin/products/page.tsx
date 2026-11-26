import Link from "next/link";
import { money } from "@/lib/pricing";
import { supabaseAdmin } from "@/lib/server/supabase";

export const metadata = { title: "Products" };

export default async function Products() {
  const { data: divisions } = await supabaseAdmin().from("divisions").select("id, name, products(id, name, slug, active, size_mode, materials, min_unit_pence, discount_tiers, templates(count))").order("sort_order");
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Products</h1>
          <p className="mt-1 text-sm text-slate">One parameter-driven product per range. Sizes and materials are settings, not SKUs.</p>
        </div>
        <Link href="/admin/products/new" className="btn-primary">New product</Link>
      </div>
      <div className="mt-6 space-y-6">
        {(divisions ?? []).map((d: any) => (
          <section key={d.id} className="panel">
            <h2 className="text-lg font-bold">{d.name}</h2>
            <ul className="mt-3 divide-y divide-rule">
              {d.products.map((p: any) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-semibold">{p.name} {!p.active && <span className="ml-2 rounded-full bg-rule px-2 py-0.5 text-xs">Hidden</span>}</p>
                    <p className="text-slate">{p.size_mode === "range" ? "Any size in range" : "Preset sizes"} · {p.materials.length} materials · {p.discount_tiers.length} discount tiers · from {money(p.min_unit_pence)} · {p.templates[0]?.count ?? 0} templates</p>
                  </div>
                  <Link className="btn-ghost btn-sm" href={`/admin/products/${p.id}`}>Edit</Link>
                </li>
              ))}
              {!d.products.length && <li className="py-3 text-sm text-slate">No products yet.</li>}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
