import "server-only";
import JSZip from "jszip";
import Papa from "papaparse";
import { enforceDoc, mergeRow } from "../design";
import { layoutText } from "../svg";
import type { DesignDoc, Product, Stage } from "../types";
import { emails, sendEmail } from "./email";
import { measureFor } from "./fonts";
import { renderPdf, renderPrintPng, renderProofPng, type ImageBank } from "./render";
import { supabaseAdmin } from "./supabase";

const sb = () => supabaseAdmin();

/** OrderID_ProductType_Date — the §07 naming convention, also used as the order directory. */
export function outputBase(orderNumber: number, productSlug: string, date = new Date()) {
  const d = date.toISOString().slice(0, 10).replace(/-/g, "");
  return `DH${orderNumber}_${productSlug}_${d}`;
}

export async function loadImages(doc: DesignDoc): Promise<ImageBank> {
  const bank: ImageBank = new Map();
  for (const el of doc.elements) {
    if (el.type !== "image" || bank.has(el.src)) continue;
    if (el.src.startsWith("data:")) {
      const [head, data] = el.src.split(",");
      bank.set(el.src, { mime: head.slice(5).split(";")[0], bytes: Buffer.from(data, "base64") });
      continue;
    }
    const { data, error } = await sb().storage.from("uploads").download(el.src);
    if (error || !data) throw new Error(`Could not load image ${el.src}`);
    bank.set(el.src, { mime: el.mime, bytes: new Uint8Array(await data.arrayBuffer()) });
  }
  return bank;
}

export async function moveStage(orderId: string, to: Stage, actorId: string | null, note?: string) {
  const { data: o } = await sb().from("orders").select("stage, number, user_id").eq("id", orderId).single();
  if (!o || o.stage === to) return;
  await sb().from("orders").update({ stage: to }).eq("id", orderId);
  await sb().from("stage_events").insert({ order_id: orderId, from_stage: o.stage, to_stage: to, actor_id: actorId, note });
  if (to === "production" || to === "completed") {
    const { data: p } = await sb().from("profiles").select("email").eq("id", o.user_id).single();
    if (p) {
      const m = emails.stage(o.number, orderId, to);
      await sendEmail(p.email, m.subject, m.text);
    }
  }
}

/** Freeze a design as the next proof version and render its preview server-side. */
export async function createProof(orderItemId: string, doc: DesignDoc, actorId: string | null, opts: { autoApprove?: string } = {}) {
  const { data: item } = await sb()
    .from("order_items")
    .select("id, order_id, csv_path, orders(number, user_id)")
    .eq("id", orderItemId)
    .single();
  if (!item) throw new Error("Order item not found");
  const order = item.orders as unknown as { number: number; user_id: string };

  const { data: prev } = await sb().from("proofs").select("id, version, status").eq("order_item_id", orderItemId).order("version", { ascending: false });
  const version = (prev?.[0]?.version ?? 0) + 1;

  // Older proofs that were never approved are superseded so only one is actionable.
  for (const p of prev ?? []) {
    if (p.status === "pending" || p.status === "changes_requested") {
      await sb().from("proofs").update({ status: "superseded" }).eq("id", p.id);
      await sb().from("proof_events").insert({ proof_id: p.id, actor_id: actorId, action: "superseded", note: `Replaced by v${version}` });
    }
  }

  const safe = enforceDoc(doc);
  // For variable-data jobs the proof shows the first CSV row so placeholders are visible as real content.
  let preview = safe;
  if (item.csv_path) {
    const rows = await loadCsv(item.csv_path);
    if (rows[0]) preview = mergeRow(safe, rows[0]);
  }
  const png = renderProofPng(preview, await loadImages(preview), `PROOF v${version}`);
  const path = `${item.order_id}/${orderItemId}/v${version}.png`;
  await sb().storage.from("proofs").upload(path, png, { contentType: "image/png", upsert: true });

  const status = opts.autoApprove ? "approved" : "pending";
  const { data: proof, error } = await sb()
    .from("proofs")
    .insert({ order_item_id: orderItemId, version, status, design_snapshot: safe, preview_path: path, created_by: actorId })
    .select("id")
    .single();
  if (error || !proof) throw new Error(error?.message ?? "Could not save proof");
  await sb().from("proof_events").insert({ proof_id: proof.id, actor_id: actorId, action: "created" });

  if (opts.autoApprove) {
    await sb().from("proof_events").insert({ proof_id: proof.id, actor_id: actorId, action: "auto_approved", note: opts.autoApprove });
    await moveStage(item.order_id, "production", actorId, "Artwork pre-approved");
    await generatePrintFiles(item.order_id);
  } else {
    await moveStage(item.order_id, "proof", actorId);
    const { data: p } = await sb().from("profiles").select("email").eq("id", order.user_id).single();
    if (p) {
      const m = emails.proofReady(order.number, item.order_id, version);
      await sendEmail(p.email, m.subject, m.text);
    }
  }
  return { id: proof.id, version };
}

export async function loadCsv(path: string): Promise<Record<string, string>[]> {
  const { data } = await sb().storage.from("uploads").download(path);
  if (!data) return [];
  const parsed = Papa.parse<Record<string, string>>(await data.text(), { header: true, skipEmptyLines: true });
  return parsed.data;
}

type MergeIssue = { row: number; field: string; value: string; size_pt: number };

/**
 * The print-file engine (§07). Only runs on an approved proof (the approval
 * gate, §08). Renders from the frozen snapshot, never from the editable design.
 */
export async function generatePrintFiles(orderId: string) {
  const { data: order } = await sb().from("orders").select("id, number, created_at").eq("id", orderId).single();
  if (!order) throw new Error("Order not found");
  const { data: items } = await sb().from("order_items").select("*, products(*)").eq("order_id", orderId);
  const created: { kind: string; path: string }[] = [];
  const issues: MergeIssue[] = [];

  // Replace any previous output so re-generation is idempotent.
  const { data: old } = await sb().from("print_files").select("path").eq("order_id", orderId);
  if (old?.length) await sb().storage.from("production").remove(old.map((f) => f.path));
  await sb().from("print_files").delete().eq("order_id", orderId);

  for (const item of items ?? []) {
    const product = item.products as Product;
    const { data: approved } = await sb()
      .from("proofs").select("id, design_snapshot").eq("order_item_id", item.id).eq("status", "approved")
      .order("version", { ascending: false }).limit(1).maybeSingle();
    if (!approved) throw new Error("Print files unlock only after a proof is approved.");

    const base = outputBase(order.number, product.slug, new Date(order.created_at));
    const dir = `${base}`;
    const put = async (name: string, body: Buffer, type: string, kind: string, row?: number) => {
      const path = `${dir}/${name}`;
      const { error } = await sb().storage.from("production").upload(path, body, { contentType: type, upsert: true });
      if (error) throw new Error(error.message);
      await sb().from("print_files").insert({ order_id: orderId, order_item_id: item.id, proof_id: approved.id, kind, path, row_index: row ?? null, bytes: body.length });
      created.push({ kind, path });
    };

    // Customer-uploaded PDF/AI: pass the original through untouched for prepress.
    if (item.kind === "upload" && item.upload_path) {
      const { data } = await sb().storage.from("uploads").download(item.upload_path);
      if (data) {
        const ext = item.upload_path.split(".").pop();
        await put(`${base}_Original.${ext}`, Buffer.from(await data.arrayBuffer()), data.type || "application/octet-stream", "upload");
      }
      continue;
    }

    const doc = approved.design_snapshot as DesignDoc;
    const images = await loadImages(doc);

    if (item.csv_path) {
      const rows = await loadCsv(item.csv_path);
      const zip = new JSZip();
      const docs: DesignDoc[] = [];
      for (let i = 0; i < rows.length; i++) {
        const d = mergeRow(doc, rows[i]);
        docs.push(d);
        for (const el of d.elements) {
          if (el.type !== "text") continue;
          const L = layoutText(el, measureFor);
          if (L.overflow) issues.push({ row: i + 1, field: el.key ?? el.id, value: el.text, size_pt: L.size_pt });
        }
        const n = String(i + 1).padStart(4, "0");
        const pdf = await renderPdf([d], images, product.dpi, `${base} row ${n}`);
        zip.file(`${base}_Row${n}.pdf`, pdf);
        await put(`rows/${base}_Row${n}.pdf`, pdf, "application/pdf", "csv-pdf", i + 1);
      }
      await put(`${base}_Merged.pdf`, await renderPdf(docs, images, product.dpi, `${base} merged`), "application/pdf", "pdf");
      await put(`${base}_Rows.zip`, await zip.generateAsync({ type: "nodebuffer" }), "application/zip", "csv-zip");
      if (issues.length) {
        const csv = Papa.unparse(issues);
        await put(`${base}_MergeReport.csv`, Buffer.from(csv), "text/csv", "report");
      }
    } else {
      await put(`${base}_Print.pdf`, await renderPdf([doc], images, product.dpi, base), "application/pdf", "pdf");
      await put(`${base}_Print.png`, renderPrintPng(doc, images, product.dpi), "image/png", "png");
    }
  }

  await sb().from("orders").update({ files_ready: true }).eq("id", orderId);
  return { files: created, issues };
}

export async function signed(bucket: "uploads" | "proofs" | "production", path: string, seconds = 3600, download?: string) {
  const { data } = await sb().storage.from(bucket).createSignedUrl(path, seconds, download ? { download } : undefined);
  return data?.signedUrl ?? null;
}
