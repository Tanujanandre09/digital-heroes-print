import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { apiUser } from "@/lib/server/auth";
import { notFound, orderFor } from "@/lib/server/access";
import { supabaseAdmin } from "@/lib/server/supabase";

/** VAT invoice / receipt as a PDF. Available once the order is paid. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const o = await orderFor(params.id, auth.session);
  if (!o || !o.paid) return notFound();
  const sb = supabaseAdmin();
  const [{ data: items }, { data: cust }] = await Promise.all([
    sb.from("order_items").select("quantity, unit_pence, discount_pct, config, price_breakdown, products(name)").eq("order_id", o.id),
    sb.from("profiles").select("full_name, email, company").eq("id", o.user_id).single(),
  ]);

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const f = await pdf.embedFont(StandardFonts.Helvetica);
  const fb = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.09, 0.11), grey = rgb(0.36, 0.39, 0.44);
  let y = 780;
  const t = (s: string, x: number, size = 10, font = f, color = ink) => page.drawText(s, { x, y, size, font, color });
  const right = (s: string, x: number, size = 10, font = f) => page.drawText(s, { x: x - font.widthOfTextAtSize(s, size), y, size, font, color: ink });
  // Standard PDF fonts can't encode "£", so amounts use the ISO code.
  const cur = (n: number) => `${o.currency} ${(n / 100).toFixed(2)}`;

  t("Digital Heroes Print", 50, 18, fb); right("VAT INVOICE / RECEIPT", 545, 11, fb); y -= 20;
  t("digitalheroes.co.in", 50, 9, f, grey); y -= 40;
  t(`Invoice DH${o.number}`, 50, 12, fb); right(`Date: ${new Date(o.paid_at ?? o.created_at).toLocaleDateString("en-GB")}`, 545); y -= 16;
  t(`Bill to: ${cust?.full_name || cust?.email}`, 50); y -= 14;
  if (cust?.company) { t(cust.company, 50); y -= 14; }
  t(cust?.email ?? "", 50, 10, f, grey); y -= 36;

  t("Item", 50, 9, fb); right("Qty", 360, 9, fb); right("Unit", 450, 9, fb); right("Amount (ex VAT)", 545, 9, fb); y -= 8;
  page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 0.5, color: grey }); y -= 16;
  for (const it of items ?? []) {
    const c = it.config as any;
    t(`${(it.products as any)?.name} ${c.w_mm} x ${c.h_mm} mm`, 50); right(String(it.quantity), 360); right(cur(it.unit_pence), 450);
    right(cur(it.unit_pence * it.quantity), 545); y -= 14;
    if (Number(it.discount_pct)) { t(`Includes ${it.discount_pct}% volume discount`, 60, 8, f, grey); y -= 14; }
    const setup = (it.price_breakdown as any)?.setup ?? 0;
    if (setup) { t("Setup", 50); right(cur(setup), 545); y -= 14; }
  }
  y -= 8; page.drawLine({ start: { x: 300, y }, end: { x: 545, y }, thickness: 0.5, color: grey }); y -= 16;
  t("Subtotal", 300); right(cur(o.subtotal_pence), 545); y -= 14;
  t(`VAT at ${o.vat_rate}%`, 300); right(cur(o.vat_pence), 545); y -= 16;
  t("Total paid", 300, 11, fb); right(cur(o.total_pence), 545, 11, fb); y -= 30;
  t(`Payment reference: ${o.payment_ref ?? "n/a"}`, 50, 8, f, grey);

  return new Response(Buffer.from(await pdf.save()), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Invoice-DH${o.number}.pdf"` },
  });
}
