"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { quote, money, VAT_RATE } from "@/lib/pricing";
import type { Product } from "@/lib/types";

const blank = {
  name: "", description: "", active: true, size_mode: "range", min_w_mm: 20, max_w_mm: 300, min_h_mm: 20, max_h_mm: 300,
  default_w_mm: 100, default_h_mm: 100, size_presets: [], materials: [{ id: "standard", name: "Standard", rate_per_cm2: 1 }],
  base_unit_pence: 0, min_unit_pence: 0, setup_pence: 0, discount_tiers: [{ min_qty: 100, pct: 10 }], min_qty: 1, max_qty: 10000,
  bleed_mm: 2, safe_mm: 2, dpi: 300, supports_csv: false,
};

export function ProductForm({ product, divisions }: { product?: any; divisions: { id: string; name: string }[] }) {
  const router = useRouter();
  const [v, setV] = useState<any>(product ?? { ...blank, slug: "", division_id: divisions[0]?.id });
  const [json, setJson] = useState({
    materials: JSON.stringify(v.materials, null, 2), discount_tiers: JSON.stringify(v.discount_tiers, null, 2), size_presets: JSON.stringify(v.size_presets, null, 2),
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: string, val: unknown) => setV({ ...v, [k]: val });
  const numF = (k: string, label: string, step = 1) => (
    <label key={k}><span className="label">{label}</span>
      <input className="field tabular" type="number" step={step} value={v[k] ?? ""} onChange={(e) => set(k, Number.isFinite(e.target.valueAsNumber) ? e.target.valueAsNumber : null)} />
    </label>
  );
  const parsed = useMemo(() => {
    try { return { ...v, materials: JSON.parse(json.materials), discount_tiers: JSON.parse(json.discount_tiers), size_presets: JSON.parse(json.size_presets) }; }
    catch { return null; }
  }, [v, json]);
  const sample = parsed ? quote(parsed as Product, { w_mm: parsed.default_w_mm, h_mm: parsed.default_h_mm, material: parsed.materials[0]?.id, orientation: "landscape", quantity: Math.max(parsed.min_qty, 100) }, VAT_RATE) : null;

  async function save() {
    if (!parsed) return setMsg({ ok: false, text: "One of the JSON fields isn't valid JSON." });
    const res = await fetch(`/api/admin/products/${product?.id ?? "new"}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setMsg({ ok: false, text: d.error ?? "Save failed." });
    setMsg({ ok: true, text: "Product saved." });
    if (!product) router.push(`/admin/products/${d.id}`);
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="panel space-y-5">
        <h1 className="text-2xl font-bold">{product ? `Edit ${product.name}` : "New product"}</h1>
        {!product && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="label">Division</span>
              <select className="field" value={v.division_id} onChange={(e) => set("division_id", e.target.value)}>{divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            </label>
            <label><span className="label">URL slug</span><input className="field font-mono" value={v.slug} onChange={(e) => set("slug", e.target.value)} placeholder="e.g. window-decals" /></label>
          </div>
        )}
        <label className="block"><span className="label">Name</span><input className="field" value={v.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label className="block"><span className="label">Description</span><textarea className="field" value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} /></label>
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-magenta" checked={v.active} onChange={(e) => set("active", e.target.checked)} /> Visible in the shop</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-magenta" checked={v.supports_csv} onChange={(e) => set("supports_csv", e.target.checked)} /> Allows CSV variable data</label>
        </div>
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="label">Sizing</legend>
          <label><span className="label">Mode</span>
            <select className="field" value={v.size_mode} onChange={(e) => set("size_mode", e.target.value)}><option value="range">Any size in range</option><option value="presets">Preset sizes</option></select>
          </label>
          {numF("default_w_mm", "Default width")}{numF("default_h_mm", "Default height")}
          {v.size_mode === "range" && <>{numF("min_w_mm", "Min width")}{numF("max_w_mm", "Max width")}{numF("min_h_mm", "Min height")}{numF("max_h_mm", "Max height")}</>}
          {numF("bleed_mm", "Bleed mm", 0.5)}{numF("safe_mm", "Safe margin mm", 0.5)}{numF("dpi", "Output DPI")}
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="label">Pricing (pence, ex VAT)</legend>
          {numF("base_unit_pence", "Base per unit")}{numF("min_unit_pence", "Minimum per unit")}{numF("setup_pence", "Setup per order")}
          {numF("min_qty", "Min quantity")}{numF("max_qty", "Max quantity")}
        </fieldset>
        {(["materials", "discount_tiers", "size_presets"] as const).map((k) => (
          <label key={k} className="block"><span className="label">{{ materials: "Materials (rate in pence per cm²)", discount_tiers: "Volume discount tiers", size_presets: "Preset sizes" }[k]}</span>
            <textarea className="field min-h-32 font-mono text-xs" value={json[k]} onChange={(e) => setJson({ ...json, [k]: e.target.value })} />
          </label>
        ))}
        {msg && <p role="status" className={`text-sm ${msg.ok ? "text-ok" : "text-magenta-dark"}`}>{msg.text}</p>}
        <button className="btn-primary" onClick={save}>Save product</button>
      </div>
      <aside className="panel h-fit text-sm lg:sticky lg:top-24">
        <h2 className="font-bold">Price check</h2>
        {sample?.ok ? (
          <p className="mt-2 text-slate">{Math.max(v.min_qty, 100)} × {v.default_w_mm} × {v.default_h_mm} mm in the first material: <strong className="text-ink">{money(sample.total)}</strong> inc. VAT ({money(sample.unit_inc_vat)} each).</p>
        ) : <p className="mt-2 text-slate">{parsed ? sample?.errors.join(" ") : "Fix the JSON to see a sample price."}</p>}
      </aside>
    </div>
  );
}
