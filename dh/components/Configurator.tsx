"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { configToQuery } from "@/lib/config";
import { quote, VAT_RATE } from "@/lib/pricing";
import type { Config, Product } from "@/lib/types";
import { ConfigFields } from "./ConfigFields";
import { PriceReadout, TierTable } from "./Price";

export function Configurator({ p, initial, templates, signedIn }: {
  p: Product;
  initial: Config;
  templates: { id: string; name: string; svg: string }[];
  signedIn: boolean;
}) {
  const [c, setC] = useState(initial);
  const [tpl, setTpl] = useState(templates[0]?.id ?? "");
  const q = useMemo(() => quote(p, c, VAT_RATE), [p, c]);
  const dest = (mode: string) => {
    const url = `/design/${p.slug}?${configToQuery(c, { t: tpl, mode })}`;
    return signedIn ? url : `/signup?next=${encodeURIComponent(url)}`;
  };

  return (
    <div className="mt-10 grid gap-8 md:grid-cols-[1fr_380px]">
      <div className="space-y-8">
        <section className="panel">
          <h2 className="text-lg font-bold">Configure</h2>
          <div className="mt-4"><ConfigFields p={p} c={c} onChange={setC} /></div>
        </section>
        {templates.length > 0 && (
          <section className="panel">
            <h2 className="text-lg font-bold">Start from a template</h2>
            <p className="mt-1 text-sm text-slate">Templates resize to whatever dimensions you choose.</p>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {templates.map((t) => (
                <button key={t.id} type="button" onClick={() => setTpl(t.id)} aria-pressed={tpl === t.id}
                  className={`rounded-xl border-2 p-3 text-left ${tpl === t.id ? "border-magenta" : "border-transparent bg-stock"}`}>
                  <div className="overflow-hidden rounded" dangerouslySetInnerHTML={{ __html: t.svg }} />
                  <span className="mt-2 block text-sm font-medium">{t.name}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        {p.supports_csv && (
          <section className="panel">
            <h2 className="text-lg font-bold">Numbered and named from a spreadsheet</h2>
            <p className="mt-2 text-sm text-slate">
              Upload a CSV with a column for each placeholder (for example <code className="font-mono">number</code> and{" "}
              <code className="font-mono">name</code>) in the designer. We generate one print file per row and shrink long
              names to fit, so nobody edits 1,000 bibs by hand.
            </p>
          </section>
        )}
      </div>

      <aside className="md:sticky md:top-24 md:self-start">
        <div className="panel crop">
          <PriceReadout q={q} qty={c.quantity} />
          <div className="mt-5 grid gap-2">
            <Link aria-disabled={!q.ok} href={q.ok ? dest("design") : "#"} className={`btn-primary ${q.ok ? "" : "pointer-events-none opacity-50"}`}>
              Design online
            </Link>
            <Link aria-disabled={!q.ok} href={q.ok ? dest("upload") : "#"} className={`btn-ghost ${q.ok ? "" : "pointer-events-none opacity-50"}`}>
              Upload finished artwork
            </Link>
          </div>
          {!signedIn && <p className="mt-3 text-xs text-slate">You'll create a free account first so we can save your design and proofs.</p>}
          <div className="mt-6 border-t border-rule pt-4">
            <h3 className="text-sm font-semibold">Volume pricing</h3>
            <div className="mt-2"><TierTable p={p} qty={c.quantity} /></div>
          </div>
        </div>
      </aside>
    </div>
  );
}
