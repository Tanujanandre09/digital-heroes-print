import Link from "next/link";
import { QuickQuote } from "@/components/QuickQuote";
import { getCatalogue, previewSvg } from "@/lib/server/catalogue";
import { supabaseServer } from "@/lib/server/supabase";
import type { DesignDoc } from "@/lib/types";

export const revalidate = 300;

export default async function Home() {
  const { divisions, products } = await getCatalogue();
  const { data: gallery } = await supabaseServer().from("gallery_items").select("id, title, design, division_id").order("sort_order");
  const names = Object.fromEntries(divisions.map((d) => [d.id, d.name]));
  const byDivision = (id: string) => products.filter((p) => p.division_id === id);
  const art: Record<string, { design: unknown }> = {};
  for (const g of gallery ?? []) art[g.division_id] ??= g;

  return (
    <>
      <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-10 sm:px-6 md:grid-cols-[1.15fr_1fr] md:pt-16">
        <div className="self-center">
          <h1 className="text-[2.5rem] font-extrabold sm:text-6xl">
            Price it, design it, approve the proof. We print it.
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg text-slate">
            Labels, race numbers, MTB boards, stamps, trophy plates and laser-cut signs from one press room. Every
            product is sized to order, priced as you type, and proofed online before anything reaches the press.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="#products" className="btn-primary">Browse products</Link>
            <Link href="/gallery" className="btn-ghost">See recent work</Link>
          </div>
        </div>
        {products.length > 0 && <QuickQuote products={products} names={names} />}
      </section>

      <section id="products" className="mx-auto max-w-6xl scroll-mt-20 px-4 sm:px-6">
        <h2 className="text-2xl font-bold sm:text-3xl">Six divisions</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {divisions.map((d) => {
            const p = byDivision(d.id)[0];
            const g = art[d.id];
            return (
              <Link key={d.id} href={p ? `/products/${p.slug}` : "/gallery"} className="crop group flex flex-col rounded-2xl bg-sheet p-5 transition-colors hover:bg-white">
                <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-stock p-6">
                  {g ? (
                    <div className="w-full max-w-[85%] shadow-[0_8px_24px_-12px_rgba(21,24,29,.45)]" dangerouslySetInnerHTML={{ __html: previewSvg(g.design as DesignDoc) }} />
                  ) : (
                    <span className="font-display text-4xl text-rule">{d.name[0]}</span>
                  )}
                </div>
                <h3 className="mt-5 text-lg font-bold">{d.name}</h3>
                <p className="mt-1 flex-1 text-sm text-slate">{d.blurb}</p>
                <span className="mt-4 text-sm font-semibold text-magenta group-hover:underline">Configure and price</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mx-auto mt-24 max-w-6xl px-4 sm:px-6">
        <h2 className="text-2xl font-bold sm:text-3xl">How an order runs</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-4">
          {[
            ["Configure", "Pick size, material and quantity. Volume discounts apply on their own."],
            ["Design", "Edit a template or upload finished artwork. Nothing can sit outside the printable area."],
            ["Approve", "We render a proof from the exact file we will print. Ask for changes or approve it."],
            ["Print", "Approval unlocks the production files. Reorder later in one click."],
          ].map(([t, d], i) => (
            <li key={t} className="border-t-2 border-ink pt-4">
              <span className="font-mono text-sm text-magenta">Step {i + 1}</span>
              <h3 className="mt-2 text-lg font-bold">{t}</h3>
              <p className="mt-1 text-sm text-slate">{d}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
