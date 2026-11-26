import "server-only";
import type { DesignDoc, Product, Template } from "../types";
import { renderSvg } from "./render";
import { supabaseServer } from "./supabase";

export type Division = { id: string; slug: string; name: string; blurb: string | null; sort_order: number };

export async function getCatalogue() {
  const sb = supabaseServer();
  const [{ data: divisions }, { data: products }] = await Promise.all([
    sb.from("divisions").select("*").order("sort_order"),
    sb.from("products").select("*").eq("active", true),
  ]);
  return { divisions: (divisions ?? []) as Division[], products: (products ?? []) as Product[] };
}

export async function getProduct(slug: string) {
  const sb = supabaseServer();
  const { data: product } = await sb.from("products").select("*, divisions(name, slug)").eq("slug", slug).maybeSingle();
  if (!product) return null;
  const { data: templates } = await sb.from("templates").select("*").eq("product_id", product.id).order("sort_order");
  return { product: product as Product & { divisions: { name: string; slug: string } }, templates: (templates ?? []) as Template[] };
}

/**
 * Server-rendered SVG for thumbnails (gallery, dashboard). Uses the same
 * renderer and font metrics as proofs; images are passed as signed URLs.
 */
export function previewSvg(doc: DesignDoc, imageUrls: Record<string, string> = {}) {
  const bank = new Map<string, { bytes: Uint8Array; mime: string }>();
  // renderSvg wants bytes; for thumbnails we point straight at URLs instead.
  // Drop the fixed pixel size so the SVG scales by its viewBox (fixes letterboxed thumbnails).
  const svg = renderSvg(doc, bank, "print", { px: 600 }).replace(/^<svg ([^>]*?) width="\d+" height="\d+"/, "<svg $1");
  if (!Object.keys(imageUrls).length) return svg.replace(/^<svg /, '<svg class="h-auto w-full" ');
  const withImages = doc.elements
    .filter((e) => e.type === "image" && imageUrls[e.src])
    .map((e) => `<image x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" preserveAspectRatio="xMidYMid meet" href="${imageUrls[(e as any).src]}"${e.rotation ? ` transform="rotate(${e.rotation} ${e.x + e.w / 2} ${e.y + e.h / 2})"` : ""}/>`)
    .join("");
  return svg.replace(/^<svg /, '<svg class="h-auto w-full" ').replace("</svg>", withImages + "</svg>");
}
