"use client";
import { orientedSize } from "@/lib/pricing";
import type { Config, Product } from "@/lib/types";

/** Size, material, orientation and quantity: the parameters that replace a SKU grid. */
export function ConfigFields({ p, c, onChange, lockQty, lockSize }: {
  p: Product;
  c: Config;
  onChange: (c: Config) => void;
  lockQty?: string;
  lockSize?: boolean;
}) {
  const set = (patch: Partial<Config>) => onChange({ ...c, ...patch });
  const { w, h } = orientedSize(c);
  return (
    <div className="grid gap-4">
      {p.size_mode === "presets" ? (
        <div>
          <span className="label">Size</span>
          <div className="flex flex-wrap gap-2">
            {p.size_presets.map((s) => {
              const on = s.w_mm === c.w_mm && s.h_mm === c.h_mm;
              return (
                <button key={s.label} type="button" disabled={lockSize} onClick={() => set({ w_mm: s.w_mm, h_mm: s.h_mm })}
                  className={`btn-sm rounded-full border px-3.5 ${on ? "border-ink bg-ink text-white" : "border-rule bg-sheet"}`}>
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">Width (mm)</span>
            <input className="field tabular" type="number" inputMode="numeric" disabled={lockSize} min={p.min_w_mm ?? 1} max={p.max_w_mm ?? undefined}
              value={Number.isFinite(c.w_mm) ? c.w_mm : ""} onChange={(e) => set({ w_mm: e.target.valueAsNumber })} />
          </label>
          <label>
            <span className="label">Height (mm)</span>
            <input className="field tabular" type="number" inputMode="numeric" disabled={lockSize} min={p.min_h_mm ?? 1} max={p.max_h_mm ?? undefined}
              value={Number.isFinite(c.h_mm) ? c.h_mm : ""} onChange={(e) => set({ h_mm: e.target.valueAsNumber })} />
          </label>
          <p className="col-span-2 -mt-2 text-xs text-slate">
            From {p.min_w_mm} × {p.min_h_mm} mm up to {p.max_w_mm} × {p.max_h_mm} mm.
          </p>
        </div>
      )}

      {c.w_mm !== c.h_mm && (
        <div>
          <span className="label">Orientation</span>
          <div className="inline-flex rounded-full border border-rule bg-sheet p-1">
            {(["portrait", "landscape"] as const).map((o) => (
              <button key={o} type="button" disabled={lockSize} onClick={() => set({ orientation: o })}
                className={`rounded-full px-4 py-1.5 text-sm capitalize ${c.orientation === o ? "bg-ink text-white" : "text-slate"}`}>
                {o}
              </button>
            ))}
          </div>
          {Number.isFinite(w) && <span className="ml-3 text-sm text-slate tabular">{w} × {h} mm</span>}
        </div>
      )}

      <label>
        <span className="label">Material</span>
        <select className="field" value={c.material} disabled={lockSize} onChange={(e) => set({ material: e.target.value })}>
          {p.materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>

      <label>
        <span className="label">Quantity</span>
        <input className="field tabular" type="number" inputMode="numeric" min={p.min_qty} max={p.max_qty} disabled={!!lockQty}
          value={Number.isFinite(c.quantity) ? c.quantity : ""} onChange={(e) => set({ quantity: e.target.valueAsNumber })} />
        {lockQty && <span className="mt-1 block text-xs text-slate">{lockQty}</span>}
      </label>
    </div>
  );
}

