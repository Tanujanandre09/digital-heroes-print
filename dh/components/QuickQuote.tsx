"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { configToQuery, defaultConfig } from "@/lib/config";
import { quote, VAT_RATE } from "@/lib/pricing";
import type { Config, Product } from "@/lib/types";
import { ConfigFields } from "./ConfigFields";
import { PriceReadout } from "./Price";

/** The homepage instant-price calculator: open to visitors, no sign-in. */
export function QuickQuote({ products, names }: { products: Product[]; names: Record<string, string> }) {
  const [pid, setPid] = useState(products[0]?.id);
  const p = products.find((x) => x.id === pid)!;
  const [configs, setConfigs] = useState<Record<string, Config>>({});
  const c = configs[pid] ?? defaultConfig(p);
  const q = useMemo(() => quote(p, c, VAT_RATE), [p, c]);
  if (!p) return null;
  return (
    <div className="panel crop shadow-[0_1px_0_#C9CED5]">
      <h2 className="text-lg font-bold">Price it now</h2>
      <p className="mt-1 text-sm text-slate">Change any option and the price updates. No quote forms.</p>
      <label className="mt-4 block">
        <span className="label">Product</span>
        <select className="field" value={pid} onChange={(e) => setPid(e.target.value)}>
          {products.map((x) => <option key={x.id} value={x.id}>{names[x.division_id]}: {x.name}</option>)}
        </select>
      </label>
      <div className="mt-4">
        <ConfigFields p={p} c={c} onChange={(n) => setConfigs({ ...configs, [pid]: n })} />
      </div>
      <div className="mt-5 border-t border-rule pt-4">
        <PriceReadout q={q} qty={c.quantity} />
      </div>
      <Link href={`/products/${p.slug}?${configToQuery(c)}`} className="btn-primary mt-5 w-full">
        Continue with {p.name.toLowerCase()}
      </Link>
    </div>
  );
}
