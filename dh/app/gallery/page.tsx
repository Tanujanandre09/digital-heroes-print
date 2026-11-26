import Link from "next/link";
import { getCatalogue, previewSvg } from "@/lib/server/catalogue";
import { supabaseServer } from "@/lib/server/supabase";
import type { DesignDoc } from "@/lib/types";

export const metadata = { title: "Gallery of work" };
export const revalidate = 300;

export default async function Gallery({ searchParams }: { searchParams: { d?: string } }) {
  const { divisions, products } = await getCatalogue();
  const { data: items } = await supabaseServer().from("gallery_items").select("*").order("sort_order");
  const active = divisions.find((d) => d.slug === searchParams.d);
  const shown = (items ?? []).filter((i) => !active || i.division_id === active.id);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 md:pt-12">
      <h1 className="text-3xl font-extrabold sm:text-5xl">Recent work</h1>
      <p className="mt-3 max-w-[36rem] text-lg text-slate">Every piece here was rendered by the same engine that makes your proof.</p>
      <nav className="mt-8 flex flex-wrap gap-2" aria-label="Filter by product family">
        <Link href="/gallery" className={`btn-sm rounded-full border px-3.5 ${!active ? "border-ink bg-ink text-white" : "border-rule bg-sheet"}`}>All</Link>
        {divisions.map((d) => (
          <Link key={d.id} href={`/gallery?d=${d.slug}`} className={`btn-sm rounded-full border px-3.5 ${active?.id === d.id ? "border-ink bg-ink text-white" : "border-rule bg-sheet"}`}>{d.name}</Link>
        ))}
      </nav>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((g) => {
          const div = divisions.find((d) => d.id === g.division_id);
          const prod = products.find((p) => p.division_id === g.division_id);
          return (
            <figure key={g.id} className="panel flex flex-col">
              <div className="flex aspect-square items-center justify-center rounded-xl bg-stock p-8">
                <div className="w-full shadow-[0_10px_30px_-14px_rgba(21,24,29,.5)]" dangerouslySetInnerHTML={{ __html: previewSvg(g.design as DesignDoc) }} />
              </div>
              <figcaption className="mt-4 flex-1">
                <p className="text-xs text-slate">{div?.name}</p>
                <p className="font-semibold">{g.title}</p>
                <p className="text-sm text-slate">{g.caption}</p>
              </figcaption>
              {prod && <Link href={`/products/${prod.slug}`} className="mt-3 text-sm font-semibold text-magenta underline">Price one like this</Link>}
            </figure>
          );
        })}
      </div>
      {!shown.length && <p className="mt-8 text-slate">No pieces in this family yet.</p>}
    </div>
  );
}
