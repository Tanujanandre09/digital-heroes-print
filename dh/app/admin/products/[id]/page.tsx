import { notFound } from "next/navigation";
import { ProductForm } from "@/components/ProductForm";
import { supabaseAdmin } from "@/lib/server/supabase";

export default async function EditProduct({ params }: { params: { id: string } }) {
  const sb = supabaseAdmin();
  const { data: divisions } = await sb.from("divisions").select("id, name").order("sort_order");
  if (params.id === "new") return <ProductForm divisions={divisions ?? []} />;
  const { data: p } = await sb.from("products").select("*").eq("id", params.id).maybeSingle();
  if (!p) notFound();
  return <ProductForm divisions={divisions ?? []} product={p} />;
}
