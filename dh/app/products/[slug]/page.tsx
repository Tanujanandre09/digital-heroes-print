import { notFound } from "next/navigation";
import { Configurator } from "@/components/Configurator";
import { configFromQuery } from "@/lib/config";
import { getSession } from "@/lib/server/auth";
import { getProduct, previewSvg } from "@/lib/server/catalogue";
import { materialize } from "@/lib/design";

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const data = await getProduct(params.slug);
  return { title: data?.product.name ?? "Product" };
}

export default async function ProductPage({ params, searchParams }: { params: { slug: string }; searchParams: Record<string, string> }) {
  const data = await getProduct(params.slug);
  if (!data) notFound();
  const { product: p, templates } = data;
  const session = await getSession();
  const initial = configFromQuery(p, searchParams);
  const thumbs = templates.map((t) => ({
    id: t.id,
    name: t.name,
    svg: previewSvg(materialize(t, p, Math.max(p.default_w_mm, p.default_h_mm), Math.min(p.default_w_mm, p.default_h_mm) )),
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 md:pt-12">
      <p className="text-sm text-slate">{p.divisions.name}</p>
      <h1 className="mt-1 text-3xl font-extrabold sm:text-5xl">{p.name}</h1>
      <p className="mt-4 max-w-[40rem] text-lg text-slate">{p.description}</p>
      <Configurator p={p} initial={initial} templates={thumbs} signedIn={!!session} />
    </div>
  );
}
