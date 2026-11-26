"use client";
import { money, type Quote } from "@/lib/pricing";
import type { Product } from "@/lib/types";

/** Live price readout. Re-keys on total so the figure ticks when options change. */
export function PriceReadout({ q, qty }: { q: Quote; qty: number }) {
  return (
    <div aria-live="polite">
      {q.ok ? (
        <>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm text-slate">Total inc. VAT</span>
            <span key={q.total} className="tick font-display text-3xl font-bold tabular sm:text-4xl">{money(q.total)}</span>
          </div>
          <dl className="mt-3 space-y-1 text-sm tabular">
            <Row k="Per item" v={`${money(q.unit_inc_vat)}${q.discount_pct ? ` (${q.discount_pct}% volume discount)` : ""}`} />
            <Row k={`${qty.toLocaleString()} × items`} v={money(q.unit * qty)} />
            {q.setup > 0 && <Row k="Setup, once per order" v={money(q.setup)} />}
            <Row k={`VAT ${q.vat_rate}%`} v={money(q.vat)} />
          </dl>
          {q.next_tier && (
            <p className="mt-3 rounded-lg bg-yellow/25 px-3 py-2 text-sm">
              Order {q.next_tier.min_qty.toLocaleString()} or more and each one drops to {money(q.next_tier.unit_inc_vat)}.
            </p>
          )}
        </>
      ) : (
        <ul className="space-y-1 text-sm text-magenta-dark">
          {q.errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

export function TierTable({ p, qty }: { p: Product; qty: number }) {
  const tiers = [{ min_qty: p.min_qty, pct: 0 }, ...p.discount_tiers];
  const active = [...tiers].reverse().find((t) => qty >= t.min_qty);
  return (
    <table className="w-full text-sm tabular">
      <caption className="sr-only">Volume discounts</caption>
      <tbody>
        {tiers.map((t) => (
          <tr key={t.min_qty} className={t === active ? "font-semibold" : "text-slate"}>
            <td className="py-1">{t.min_qty.toLocaleString()}+</td>
            <td className="py-1 text-right">{t.pct ? `${t.pct}% off` : "Standard price"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
