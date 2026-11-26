import { notFound } from "next/navigation";
import { Designer } from "@/components/Designer";
import { configFromQuery } from "@/lib/config";
import { requireUser } from "@/lib/server/auth";
import { getProduct } from "@/lib/server/catalogue";
import { loadCsv } from "@/lib/server/engine";
import { supabaseServer } from "@/lib/server/supabase";
import type { Config, DesignDoc } from "@/lib/types";

export const metadata = { title: "Designer" };

/**
 * Three entry points share one designer:
 *   /design/:slug?w=&h=&m=&o=&q=&t=      new design from a template
 *   /design/:slug?design=<id>            reopen a saved design
 *   /design/:slug?order=<id>&item=<id>   revise artwork after "request changes"
 */
export default async function DesignPage({ params, searchParams }: { params: { slug: string }; searchParams: Record<string, string> }) {
  const session = await requireUser(`/design/${params.slug}`);
  const data = await getProduct(params.slug);
  if (!data) notFound();
  const { product, templates } = data;
  const sb = supabaseServer();

  let config: Config = configFromQuery(product, searchParams);
  let doc: DesignDoc | null = null;
  let saved: { id: string; name: string } | undefined;
  let change: Parameters<typeof Designer>[0]["change"];

  if (searchParams.design) {
    const { data: d } = await sb.from("designs").select("*").eq("id", searchParams.design).maybeSingle(); // RLS: own designs only
    if (d && d.product_id === product.id) {
      config = d.config as Config;
      doc = d.design as DesignDoc;
      saved = { id: d.id, name: d.name };
    }
  }

  if (searchParams.order && searchParams.item) {
    const { data: o } = await sb.from("orders").select("id, number, stage, user_id").eq("id", searchParams.order).maybeSingle();
    const { data: item } = await sb.from("order_items").select("id, config, csv_path, product_id").eq("id", searchParams.item).eq("order_id", searchParams.order).maybeSingle();
    if (!o || !item || o.user_id !== session.id) notFound();
    const { data: latest } = await sb.from("proofs").select("design_snapshot, proof_events(action, note, created_at)").eq("order_item_id", item.id).order("version", { ascending: false }).limit(1).maybeSingle();
    const notes = ((latest?.proof_events ?? []) as { action: string; note: string | null }[]).filter((e) => e.action === "changes_requested");
    config = item.config as Config;
    doc = (latest?.design_snapshot as DesignDoc) ?? null;
    change = {
      orderId: o.id, itemId: item.id, orderNumber: o.number,
      note: notes.at(-1)?.note ?? null,
      csvRows: item.csv_path ? (await loadCsv(item.csv_path)).slice(0, 2000) : null,
    };
  }

  // Signed URLs so uploaded logos display in the canvas.
  const imageUrls: Record<string, string> = {};
  const paths = (doc?.elements ?? []).flatMap((e) => (e.type === "image" && !e.src.startsWith("data:") ? [e.src] : []));
  if (paths.length) {
    const { data: signed } = await sb.storage.from("uploads").createSignedUrls(paths, 60 * 60 * 24);
    for (const s of signed ?? []) if (s.path && s.signedUrl) imageUrls[s.path] = s.signedUrl;
  }

  return (
    <Designer
      product={product}
      templates={templates}
      initialConfig={config}
      initialDoc={doc}
      initialTemplateId={searchParams.t}
      imageUrls={imageUrls}
      mode={searchParams.mode === "upload" ? "upload" : "design"}
      userId={session.id}
      saved={saved}
      change={change}
    />
  );
}
