import { z } from "zod";
import { apiUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabase";

const n = z.number().finite();
const body = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(1000).nullable(),
  active: z.boolean(),
  size_mode: z.enum(["range", "presets"]),
  min_w_mm: n.nullable(), max_w_mm: n.nullable(), min_h_mm: n.nullable(), max_h_mm: n.nullable(),
  default_w_mm: n.positive(), default_h_mm: n.positive(),
  size_presets: z.array(z.object({ label: z.string(), w_mm: n.positive(), h_mm: n.positive() })),
  materials: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), name: z.string(), rate_per_cm2: n.min(0) })).min(1),
  base_unit_pence: z.number().int().min(0), min_unit_pence: z.number().int().min(0), setup_pence: z.number().int().min(0),
  discount_tiers: z.array(z.object({ min_qty: z.number().int().positive(), pct: n.min(0).max(90) })),
  min_qty: z.number().int().positive(), max_qty: z.number().int().positive(),
  bleed_mm: n.min(0), safe_mm: n.min(0), dpi: z.number().int().min(72).max(1200), supports_csv: z.boolean(),
});

/** Update a parameter-driven product. "new" as the id creates one in the given division. */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser({ admin: true });
  if ("error" in auth) return auth.error;
  const raw = await req.json().catch(() => null);
  const parsed = body.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return Response.json({ error: `${i.path.join(".")}: ${i.message}` }, { status: 400 });
  }
  const sb = supabaseAdmin();
  if (params.id === "new") {
    const slug = String(raw.slug ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "-");
    if (!slug || !raw.division_id) return Response.json({ error: "Slug and division are required." }, { status: 400 });
    const { data, error } = await sb.from("products").insert({ ...parsed.data, slug, division_id: raw.division_id }).select("id").single();
    if (error) return Response.json({ error: error.message }, { status: 400 });
    // Every product needs at least one template so the designer has a starting point.
    await sb.from("templates").insert({ product_id: data.id, name: "Blank", elements: [] });
    return Response.json({ ok: true, id: data.id });
  }
  const { error } = await sb.from("products").update(parsed.data).eq("id", params.id);
  if (error) return Response.json({ error: error.message }, { status: 400 });
  return Response.json({ ok: true, id: params.id });
}
