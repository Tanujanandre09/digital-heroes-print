"use client";
import Papa from "papaparse";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/client/supabase";
import { loadDesignFonts, measureFor } from "@/lib/client/measure";
import { clampToArea, materialize, mergeRow, placeholderKeys, resize, uid } from "@/lib/design";
import { money, orientedSize, quote, VAT_RATE } from "@/lib/pricing";
import { layoutText } from "@/lib/svg";
import { FONTS, type Config, type DesignDoc, type DesignEl, type FontId, type Product, type Template, type TextEl } from "@/lib/types";
import { ConfigFields } from "./ConfigFields";

type Csv = { path: string; name: string; rows: Record<string, string>[]; headers: string[] };
type Upload = { path: string; name: string; meta: { pages: number; w_mm: number; h_mm: number; matches: boolean } | null };

export type DesignerProps = {
  product: Product;
  templates: Template[];
  initialConfig: Config;
  initialDoc: DesignDoc | null;
  initialTemplateId?: string;
  imageUrls: Record<string, string>;
  mode: "design" | "upload";
  userId: string;
  saved?: { id: string; name: string };
  change?: { orderId: string; itemId: string; orderNumber: number; note: string | null; csvRows: Record<string, string>[] | null };
};

const DEFAULT_FIT = { max_pt: 48, min_pt: 6, tracking: 0, min_tracking: -40, shrink_to_fit: true };

export function Designer(props: DesignerProps) {
  const { product: p, templates, change } = props;
  const router = useRouter();
  const [config, setConfig] = useState(props.initialConfig);
  const size = orientedSize(config);
  const [doc, setDoc] = useState<DesignDoc>(() => {
    if (props.initialDoc) return props.initialDoc;
    const t = templates.find((x) => x.id === props.initialTemplateId) ?? templates[0];
    const blank: Template = { id: "blank", name: "Blank", background: "#FFFFFF", elements: [] };
    return materialize(props.mode === "upload" ? blank : t ?? blank, p, size.w, size.h);
  });
  const [sel, setSel] = useState<string | null>(null);
  const [urls, setUrls] = useState(props.imageUrls);
  const [csv, setCsv] = useState<Csv | null>(null);
  const [row, setRow] = useState(0);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [name, setName] = useState(props.saved?.name ?? `${p.name} design`);
  const [designId, setDesignId] = useState(props.saved?.id);
  const [tab, setTab] = useState<"edit" | "size" | "data">(props.mode === "upload" ? "edit" : "edit");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [, setFontsReady] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => { loadDesignFonts().then(() => setFontsReady((n) => n + 1)); }, []);

  // Size changes rescale the layout proportionally (locked when revising a paid order).
  useEffect(() => {
    if (!Number.isFinite(size.w) || !Number.isFinite(size.h) || size.w <= 0 || size.h <= 0) return;
    setDoc((d) => (d.w_mm === size.w && d.h_mm === size.h ? d : resize(d, p, size.w, size.h)));
  }, [size.w, size.h, p]);

  const rows = csv?.rows ?? change?.csvRows ?? null;
  const qty = rows && !change ? rows.length : config.quantity;
  const q = useMemo(() => quote(p, { ...config, quantity: qty }, VAT_RATE), [p, config, qty]);
  const shown = useMemo(() => (rows?.[row] ? mergeRow(doc, rows[row]) : doc), [doc, rows, row]);
  const selected = doc.elements.find((e) => e.id === sel) ?? null;
  const keys = useMemo(() => placeholderKeys(doc), [doc]);

  const overflows = useMemo(() => {
    const list: string[] = [];
    const docs = rows ? rows.map((r) => mergeRow(doc, r)) : [doc];
    docs.forEach((d, i) => d.elements.forEach((e) => {
      if (e.type === "text" && e.text && layoutText(e, measureFor).overflow) list.push(rows ? `Row ${i + 1}: “${e.text}”` : `“${e.text}”`);
    }));
    return list;
  }, [doc, rows]);

  const update = useCallback((id: string, patch: Partial<DesignEl>) => {
    setDoc((d) => ({ ...d, elements: d.elements.map((e) => (e.id === id ? clampToArea({ ...e, ...patch } as DesignEl, d.printArea) : e)) }));
  }, []);

  // ---------- pointer interaction --------------------------------------
  const drag = useRef<{ id: string; kind: "move" | "resize"; sx: number; sy: number; el: DesignEl } | null>(null);
  const toSvg = (cx: number, cy: number) => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const pt = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: pt.x, y: pt.y };
  };
  function start(e: React.PointerEvent, el: DesignEl, kind: "move" | "resize") {
    e.stopPropagation();
    setSel(el.id);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const pt = toSvg(e.clientX, e.clientY);
    drag.current = { id: el.id, kind, sx: pt.x, sy: pt.y, el };
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const pt = toSvg(e.clientX, e.clientY);
    const dx = pt.x - d.sx, dy = pt.y - d.sy;
    if (d.kind === "move") update(d.id, { x: d.el.x + dx, y: d.el.y + dy });
    else {
      // Resize in the element's own (rotated) frame.
      const r = (-d.el.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(r) - dy * Math.sin(r), ly = dx * Math.sin(r) + dy * Math.cos(r);
      update(d.id, { w: Math.max(3, d.el.w + lx), h: Math.max(3, d.el.h + ly) });
    }
  }
  const end = () => { drag.current = null; };

  // Keyboard nudging for precise placement and accessibility.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!selected || (e.target as HTMLElement).closest("input, textarea, select")) return;
      const step = e.shiftKey ? 5 : 0.5;
      const map: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (map[e.key]) { e.preventDefault(); update(selected.id, { x: selected.x + map[e.key][0], y: selected.y + map[e.key][1] }); }
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(selected.id); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------- element actions -------------------------------------------
  function add(el: DesignEl) {
    setDoc((d) => ({ ...d, elements: [...d.elements, clampToArea(el, d.printArea)] }));
    setSel(el.id);
    setTab("edit");
  }
  function addText() {
    const a = doc.printArea;
    add({ id: uid(), type: "text", text: "Your text", x: a.x + a.w * 0.1, y: a.y + a.h * 0.4, w: a.w * 0.8, h: a.h * 0.2, rotation: 0, font: "lato-bold", color: "#15181D", align: "center", fit: DEFAULT_FIT });
  }
  function addShape() {
    const a = doc.printArea;
    add({ id: uid(), type: "rect", x: a.x, y: a.y, w: a.w, h: a.h * 0.15, rotation: 0, fill: "#D4006F" });
  }
  function remove(id: string) {
    setDoc((d) => ({ ...d, elements: d.elements.filter((e) => e.id !== id) }));
    setSel(null);
  }
  function layer(id: string, dir: 1 | -1) {
    setDoc((d) => {
      const i = d.elements.findIndex((e) => e.id === id), j = i + dir;
      if (j < 0 || j >= d.elements.length) return d;
      const els = [...d.elements];
      [els[i], els[j]] = [els[j], els[i]];
      return { ...d, elements: els };
    });
  }

  async function storeFile(file: File) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
    const path = `${props.userId}/${crypto.randomUUID()}.${ext}`;
    const sb = supabaseBrowser();
    const { error } = await sb.storage.from("uploads").upload(path, file, { contentType: file.type || undefined });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    const { data } = await sb.storage.from("uploads").createSignedUrl(path, 60 * 60 * 24);
    return { path, url: data?.signedUrl ?? "" };
  }

  const imgSize = (url: string) => new Promise<{ w: number; h: number }>((res) => {
    const i = new Image();
    i.onload = () => res({ w: i.naturalWidth || 1, h: i.naturalHeight || 1 });
    i.onerror = () => res({ w: 1, h: 1 });
    i.src = url;
  });

  async function onImage(file: File | undefined, fill = false) {
    if (!file) return;
    const okTypes = ["image/png", "image/jpeg", "image/svg+xml"];
    if (!okTypes.includes(file.type)) return setMsg({ kind: "error", text: "Logos must be PNG, JPG or SVG." });
    if (file.size > 25 * 1024 * 1024) return setMsg({ kind: "error", text: "That file is over 25 MB. Export it smaller and try again." });
    setBusy("Uploading");
    try {
      const { path, url } = await storeFile(file);
      setUrls((u) => ({ ...u, [path]: url }));
      const n = await imgSize(url);
      const a = doc.printArea;
      const s = Math.min((fill ? a.w : a.w * 0.5) / n.w, (fill ? a.h : a.h * 0.5) / n.h);
      const w = n.w * s, h = n.h * s;
      if (fill) setDoc((d) => ({ ...d, elements: [] }));
      add({ id: uid(), type: "image", src: path, mime: file.type, x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2, w, h, rotation: 0 });
      setMsg(null);
    } catch (e: any) {
      setMsg({ kind: "error", text: e.message });
    }
    setBusy(null);
  }

  async function onArtwork(file: File | undefined) {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (["png", "jpg", "jpeg", "svg"].includes(ext ?? "")) { setUpload(null); return onImage(file, true); }
    if (!["pdf", "ai"].includes(ext ?? "")) return setMsg({ kind: "error", text: "Upload a PDF, AI, SVG or PNG file." });
    if (file.size > 50 * 1024 * 1024) return setMsg({ kind: "error", text: "That file is over 50 MB. Flatten or compress it and try again." });
    setBusy("Checking your file");
    try {
      // Preflight in the browser: page count and page size against the ordered size.
      let meta: Upload["meta"] = null;
      try {
        const { PDFDocument } = await import("pdf-lib");
        const pdf = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
        const pg = pdf.getPage(0).getSize();
        const w = (pg.width * 25.4) / 72, h = (pg.height * 25.4) / 72;
        const near = (a: number, b: number) => Math.abs(a - b) <= 1.5;
        const b = p.bleed_mm;
        const matches = [[size.w, size.h], [size.w + 2 * b, size.h + 2 * b]].some(([x, y]) => (near(w, x) && near(h, y)) || (near(w, y) && near(h, x)));
        meta = { pages: pdf.getPageCount(), w_mm: Math.round(w * 10) / 10, h_mm: Math.round(h * 10) / 10, matches };
      } catch { /* older AI files are not PDF-compatible; staff preflight them */ }
      const { path } = await storeFile(file);
      setUpload({ path, name: file.name, meta });
      setMsg(null);
    } catch (e: any) {
      setMsg({ kind: "error", text: e.message });
    }
    setBusy(null);
  }

  async function onCsv(file: File | undefined) {
    if (!file) return;
    setBusy("Reading spreadsheet");
    const text = await file.text();
    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
    const headers = (parsed.meta.fields ?? []).map((h) => h.toLowerCase());
    const missing = keys.filter((k) => !headers.includes(k));
    if (!parsed.data.length) { setBusy(null); return setMsg({ kind: "error", text: "That CSV has no rows." }); }
    if (missing.length) { setBusy(null); return setMsg({ kind: "error", text: `The CSV needs a column for: ${missing.join(", ")}. Found: ${headers.join(", ") || "none"}.` }); }
    if (parsed.data.length > p.max_qty) { setBusy(null); return setMsg({ kind: "error", text: `That's ${parsed.data.length} rows; the maximum for one order is ${p.max_qty}.` }); }
    if (parsed.data.length < p.min_qty) { setBusy(null); return setMsg({ kind: "error", text: `This product has a minimum of ${p.min_qty}. Your CSV has ${parsed.data.length} rows.` }); }
    try {
      const { path } = await storeFile(new File([text], file.name, { type: "text/csv" }));
      setCsv({ path, name: file.name, rows: parsed.data, headers });
      setRow(0);
      setMsg({ kind: "ok", text: `${parsed.data.length} rows loaded. Quantity is set from your spreadsheet.` });
    } catch (e: any) {
      setMsg({ kind: "error", text: e.message });
    }
    setBusy(null);
  }

  // ---------- save / order ---------------------------------------------
  async function save() {
    setBusy("Saving");
    const sb = supabaseBrowser();
    const record = { user_id: props.userId, product_id: p.id, name, config: { ...config, quantity: qty }, design: doc, kind: upload ? "upload" : "designer", upload_path: upload?.path ?? null };
    const res = designId ? await sb.from("designs").update(record).eq("id", designId).select("id").single() : await sb.from("designs").insert(record).select("id").single();
    setBusy(null);
    if (res.error) return setMsg({ kind: "error", text: res.error.message });
    setDesignId(res.data.id);
    setMsg({ kind: "ok", text: "Design saved to your account." });
  }

  async function order() {
    if (p.supports_csv && keys.length && !csv && !confirm("No CSV attached, so every item will print with the same text. Continue?")) return;
    setBusy("Preparing checkout");
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_id: p.id, config: { ...config, quantity: qty }, doc, name, design_id: designId, upload: upload ?? undefined, csv_path: csv?.path }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setBusy(null); return setMsg({ kind: "error", text: data.error ?? "Checkout failed. Try again." }); }
    window.location.href = data.url;
  }

  async function sendRevision() {
    if (!change) return;
    setBusy("Creating your new proof");
    const res = await fetch(`/api/orders/${change.orderId}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: change.itemId, doc }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setBusy(null); return setMsg({ kind: "error", text: data.error ?? "Could not create the proof." }); }
    router.push(`/dashboard/orders/${change.orderId}`);
    router.refresh();
  }

  // ---------- render ----------------------------------------------------
  const b = doc.bleed_mm;
  const hair = Math.max(0.2, doc.w_mm / 400);
  const pa = doc.printArea;
  const keyed = !!(rows && selected?.type === "text" && (selected.key || /\{\{/.test(selected.text)));

  return (
    <div className="mx-auto max-w-7xl px-0 pb-28 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-6 sm:px-0">
        <div>
          <p className="text-sm text-slate">{change ? `Revising order DH${change.orderNumber}` : p.name}</p>
          <input aria-label="Design name" className="mt-1 w-full max-w-md border-b border-transparent bg-transparent font-display text-2xl font-bold outline-none focus:border-ink" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <span className="text-sm text-slate tabular">{size.w} × {size.h} mm{b ? ` + ${b} mm bleed` : ""}</span>
      </div>
      {change?.note && <p className="mx-4 mt-4 rounded-lg bg-yellow/30 px-4 py-3 text-sm sm:mx-0">You asked for: “{change.note}”</p>}

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Canvas */}
        <div className="bg-[#DDE1E6] px-3 py-6 sm:rounded-2xl sm:px-8 sm:py-10">
          {upload ? (
            <div className="mx-auto max-w-md rounded-xl bg-sheet p-6 text-center">
              <p className="font-display text-lg font-bold">{upload.name}</p>
              {upload.meta ? (
                <p className={`mt-2 text-sm ${upload.meta.matches ? "text-ok" : "text-magenta-dark"}`}>
                  {upload.meta.pages} page{upload.meta.pages === 1 ? "" : "s"}, {upload.meta.w_mm} × {upload.meta.h_mm} mm.{" "}
                  {upload.meta.matches ? "Matches your ordered size." : `Expected ${size.w} × ${size.h} mm (or with ${b} mm bleed). We'll scale to fit and show you on the proof.`}
                </p>
              ) : (
                <p className="mt-2 text-sm text-slate">We couldn't read the page size, so our team will preflight it and send you a proof.</p>
              )}
              <button className="btn-ghost btn-sm mt-4" onClick={() => setUpload(null)}>Remove file</button>
            </div>
          ) : (
            <svg ref={svgRef} viewBox={`${-b - 2} ${-b - 2} ${doc.w_mm + 2 * b + 4} ${doc.h_mm + 2 * b + 4}`} className="mx-auto block max-h-[62vh] w-full touch-none select-none"
              onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerDown={() => setSel(null)} role="application" aria-label="Design canvas">
              <rect x={-b} y={-b} width={doc.w_mm + 2 * b} height={doc.h_mm + 2 * b} fill={doc.background} />
              {shown.elements.map((el) => <El key={el.id} el={el} url={el.type === "image" ? urls[el.src] ?? (el.src.startsWith("data:") ? el.src : undefined) : undefined} onDown={(e) => start(e, doc.elements.find((x) => x.id === el.id)!, "move")} />)}
              {/* Bleed tint, trim line and print area */}
              <path fill="#15181D" fillOpacity={0.16} fillRule="evenodd" pointerEvents="none"
                d={`M${-b} ${-b}h${doc.w_mm + 2 * b}v${doc.h_mm + 2 * b}h${-doc.w_mm - 2 * b}z M0 0v${doc.h_mm}h${doc.w_mm}v${-doc.h_mm}z`} />
              <rect x={0} y={0} width={doc.w_mm} height={doc.h_mm} fill="none" stroke="#D4006F" strokeWidth={hair} pointerEvents="none" />
              <rect x={pa.x} y={pa.y} width={pa.w} height={pa.h} fill="none" stroke="#0091C7" strokeWidth={hair} strokeDasharray={`${hair * 5} ${hair * 3}`} pointerEvents="none" />
              {selected && (
                <g transform={`rotate(${selected.rotation} ${selected.x + selected.w / 2} ${selected.y + selected.h / 2})`}>
                  <rect x={selected.x} y={selected.y} width={selected.w} height={selected.h} fill="none" stroke="#15181D" strokeWidth={hair} strokeDasharray={`${hair * 3} ${hair * 2}`} pointerEvents="none" />
                  <circle cx={selected.x + selected.w} cy={selected.y + selected.h} r={Math.max(2.2, doc.w_mm / 45)} fill="#fff" stroke="#15181D" strokeWidth={hair}
                    className="cursor-nwse-resize" onPointerDown={(e) => start(e, selected, "resize")} />
                </g>
              )}
            </svg>
          )}
          <p className="mt-4 text-center text-xs text-slate">
            <span className="text-magenta">Solid line</span>: trim. <span className="text-cyan">Dashed line</span>: printable area; elements can't leave it. Shaded edge is bleed.
          </p>
          {rows && !upload && (
            <div className="mt-3 flex items-center justify-center gap-3 text-sm">
              <button className="btn-ghost btn-sm" disabled={row === 0} onClick={() => setRow(row - 1)}>Previous row</button>
              <span className="tabular">Row {row + 1} of {rows.length}</span>
              <button className="btn-ghost btn-sm" disabled={row >= rows.length - 1} onClick={() => setRow(row + 1)}>Next row</button>
            </div>
          )}
        </div>

        {/* Panel */}
        <div className="px-4 sm:px-0">
          <div className="flex gap-1 rounded-full bg-sheet p-1" role="tablist">
            {([["edit", "Edit"], ["size", "Size & quantity"], ...(p.supports_csv ? [["data", "Spreadsheet"]] : [])] as [typeof tab, string][]).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-full px-3 py-2 text-sm ${tab === k ? "bg-ink text-white" : "text-slate"}`}>{l}</button>
            ))}
          </div>

          <div className="panel mt-4">
            {tab === "edit" && (
              <div className="space-y-5">
                {!upload && (
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-ghost btn-sm" onClick={addText}>Add text</button>
                    <label className="btn-ghost btn-sm cursor-pointer">Add logo<input type="file" accept="image/png,image/jpeg,image/svg+xml" className="sr-only" onChange={(e) => onImage(e.target.files?.[0])} /></label>
                    <button className="btn-ghost btn-sm" onClick={addShape}>Add shape</button>
                  </div>
                )}
                <label className="block">
                  <span className="label">{props.mode === "upload" ? "Your artwork file" : "Or upload finished artwork"}</span>
                  <input type="file" accept=".pdf,.ai,.svg,.png,.jpg,.jpeg" className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-white" onChange={(e) => onArtwork(e.target.files?.[0])} disabled={!!change} />
                  <span className="mt-1 block text-xs text-slate">PDF, AI, SVG or PNG. PNG and SVG stay editable here.</span>
                </label>
                {!upload && (
                  <label className="flex items-center gap-3 text-sm">
                    <span className="text-slate">Background</span>
                    <input type="color" value={doc.background} onChange={(e) => setDoc({ ...doc, background: e.target.value })} className="h-9 w-12 rounded border border-rule" />
                  </label>
                )}
                {selected && !upload ? (
                  <Inspector el={selected} keyed={keyed} csvEnabled={p.supports_csv} update={(patch) => update(selected.id, patch)}
                    remove={() => remove(selected.id)} up={() => layer(selected.id, 1)} down={() => layer(selected.id, -1)} />
                ) : !upload && <p className="text-sm text-slate">Tap an element on the canvas to edit it. Use arrow keys to nudge.</p>}
              </div>
            )}
            {tab === "size" && (
              <ConfigFields p={p} c={config} onChange={setConfig} lockSize={!!change}
                lockQty={change ? "Quantity is fixed for a paid order." : csv ? `Set by your spreadsheet (${csv.rows.length} rows).` : undefined} />
            )}
            {tab === "data" && (
              <div className="space-y-4 text-sm">
                <p className="text-slate">
                  Placeholders in this design: {keys.length ? keys.map((k) => <code key={k} className="mr-1 rounded bg-stock px-1.5 py-0.5 font-mono">{k}</code>) : "none yet. Select a text element and give it a placeholder name."}
                </p>
                <p className="text-slate">Your CSV needs a header row with those column names. Each row becomes one printed item.</p>
                {!change && (
                  <input type="file" accept=".csv,text/csv" onChange={(e) => onCsv(e.target.files?.[0])}
                    className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-white" />
                )}
                {csv && (
                  <div className="flex items-center justify-between rounded-lg bg-stock px-3 py-2">
                    <span>{csv.name}: {csv.rows.length} rows</span>
                    <button className="text-magenta-dark underline" onClick={() => { setCsv(null); setRow(0); }}>Remove</button>
                  </div>
                )}
              </div>
            )}
          </div>

          {overflows.length > 0 && (
            <div className="mt-4 rounded-xl bg-yellow/30 p-4 text-sm" role="status">
              <p className="font-semibold">{overflows.length} item{overflows.length === 1 ? "" : "s"} won't fit at the minimum size</p>
              <ul className="mt-1 max-h-28 overflow-auto text-slate">{overflows.slice(0, 20).map((o) => <li key={o}>{o}</li>)}</ul>
              <p className="mt-1">Make the box wider, lower the minimum size, or shorten the text.</p>
            </div>
          )}
          {msg && <p role={msg.kind === "error" ? "alert" : "status"} className={`mt-4 text-sm ${msg.kind === "error" ? "text-magenta-dark" : "text-ok"}`}>{msg.text}</p>}
        </div>
      </div>

      {/* Sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-sheet/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            {change ? <span className="text-sm text-slate">Already paid. A new proof version will be created.</span> : q.ok ? (
              <><span key={q.total} className="tick font-display text-xl font-bold tabular">{money(q.total)}</span>
                <span className="ml-2 hidden text-sm text-slate sm:inline">{qty.toLocaleString()} × {money(q.unit_inc_vat)} inc. VAT</span></>
            ) : <span className="text-sm text-magenta-dark">{q.errors[0]}</span>}
          </div>
          <div className="flex shrink-0 gap-2">
            {change ? (
              <button className="btn-primary" disabled={!!busy} onClick={sendRevision}>{busy ?? "Send for new proof"}</button>
            ) : (
              <>
                <button className="btn-ghost" disabled={!!busy} onClick={save}>Save</button>
                <button className="btn-primary" disabled={!!busy || !q.ok} onClick={order}>{busy ?? "Order and pay"}</button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function El({ el, url, onDown }: { el: DesignEl; url?: string; onDown: (e: React.PointerEvent) => void }) {
  const tf = el.rotation ? `rotate(${el.rotation} ${el.x + el.w / 2} ${el.y + el.h / 2})` : undefined;
  const common = { onPointerDown: onDown, className: "cursor-move" };
  if (el.type === "rect") return <rect x={el.x} y={el.y} width={el.w} height={el.h} rx={el.radius ?? 0} fill={el.fill} transform={tf} {...common} />;
  if (el.type === "image")
    return (
      <g transform={tf} {...common}>
        <rect x={el.x} y={el.y} width={el.w} height={el.h} fill="transparent" />
        {url && <image href={url} x={el.x} y={el.y} width={el.w} height={el.h} preserveAspectRatio="xMidYMid meet" />}
      </g>
    );
  const L = layoutText(el, measureFor);
  const f = FONTS[el.font];
  return (
    <g transform={tf} {...common}>
      <rect x={el.x} y={el.y} width={el.w} height={el.h} fill="transparent" />
      <text x={L.x} y={L.baseline} fontFamily={f.family} fontWeight={f.weight} fontSize={L.size_mm} letterSpacing={L.spacing_mm} fill={el.color}>{el.text}</text>
    </g>
  );
}

function Inspector({ el, keyed, csvEnabled, update, remove, up, down }: {
  el: DesignEl; keyed: boolean; csvEnabled: boolean;
  update: (p: Partial<DesignEl>) => void; remove: () => void; up: () => void; down: () => void;
}) {
  const t = el.type === "text" ? (el as TextEl) : null;
  const fit = t?.fit;
  return (
    <div className="space-y-4 border-t border-rule pt-4">
      {t && fit && (
        <>
          <label className="block"><span className="label">Text</span>
            <input className="field" value={t.text} onChange={(e) => update({ text: e.target.value } as Partial<TextEl>)} />
            {keyed && <span className="mt-1 block text-xs text-slate">Filled from your spreadsheet when printed.</span>}
          </label>
          {csvEnabled && (
            <label className="block"><span className="label">Placeholder name (CSV column)</span>
              <input className="field font-mono" placeholder="e.g. number" value={t.key ?? ""} onChange={(e) => update({ key: e.target.value.trim().toLowerCase() || undefined } as Partial<TextEl>)} />
            </label>
          )}
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <label><span className="label">Font</span>
              <select className="field" value={t.font} onChange={(e) => update({ font: e.target.value as FontId } as Partial<TextEl>)}>
                {Object.entries(FONTS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
              </select>
            </label>
            <label><span className="label">Colour</span>
              <input type="color" value={t.color} onChange={(e) => update({ color: e.target.value } as Partial<TextEl>)} className="h-[46px] w-14 rounded-lg border border-rule" />
            </label>
          </div>
          <div className="inline-flex rounded-full border border-rule p-1">
            {(["left", "center", "right"] as const).map((a) => (
              <button key={a} onClick={() => update({ align: a } as Partial<TextEl>)} className={`rounded-full px-3 py-1 text-sm capitalize ${t.align === a ? "bg-ink text-white" : "text-slate"}`}>{a}</button>
            ))}
          </div>
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="label">Fitting</legend>
            <label><span className="text-xs text-slate">Max size (pt)</span>
              <input className="field tabular" type="number" min={4} value={fit.max_pt} onChange={(e) => update({ fit: { ...fit, max_pt: e.target.valueAsNumber || fit.max_pt } } as Partial<TextEl>)} />
            </label>
            <label><span className="text-xs text-slate">Min size (pt)</span>
              <input className="field tabular" type="number" min={2} value={fit.min_pt} onChange={(e) => update({ fit: { ...fit, min_pt: e.target.valueAsNumber || fit.min_pt } } as Partial<TextEl>)} />
            </label>
            <label className="col-span-2"><span className="text-xs text-slate">Tightest tracking: {fit.min_tracking}</span>
              <input className="w-full accent-magenta" type="range" min={-120} max={0} step={5} value={fit.min_tracking} onChange={(e) => update({ fit: { ...fit, min_tracking: e.target.valueAsNumber } } as Partial<TextEl>)} />
            </label>
            <label className="col-span-2 flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-magenta" checked={fit.shrink_to_fit} onChange={(e) => update({ fit: { ...fit, shrink_to_fit: e.target.checked } } as Partial<TextEl>)} />
              Shrink to fit the box
            </label>
          </fieldset>
        </>
      )}
      {el.type === "rect" && (
        <label className="flex items-center gap-3 text-sm"><span className="text-slate">Fill</span>
          <input type="color" value={el.fill} onChange={(e) => update({ fill: e.target.value } as any)} className="h-9 w-12 rounded border border-rule" />
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label><span className="text-xs text-slate">Width (mm)</span>
          <input className="field tabular" type="number" step="0.5" value={Math.round(el.w * 10) / 10} onChange={(e) => e.target.valueAsNumber > 0 && update({ w: e.target.valueAsNumber })} />
        </label>
        <label><span className="text-xs text-slate">Height (mm)</span>
          <input className="field tabular" type="number" step="0.5" value={Math.round(el.h * 10) / 10} onChange={(e) => e.target.valueAsNumber > 0 && update({ h: e.target.valueAsNumber })} />
        </label>
      </div>
      <label className="block"><span className="text-xs text-slate">Rotation: {el.rotation}°</span>
        <input className="w-full accent-magenta" type="range" min={-180} max={180} value={el.rotation} onChange={(e) => update({ rotation: e.target.valueAsNumber })} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost btn-sm" onClick={up}>Bring forward</button>
        <button className="btn-ghost btn-sm" onClick={down}>Send back</button>
        <button className="btn-ghost btn-sm text-magenta-dark" onClick={remove}>Delete</button>
      </div>
    </div>
  );
}
