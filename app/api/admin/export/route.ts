import Papa from "papaparse";
import { apiUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabase";

/**
 * Paid orders as a Xero "Sales invoice" import CSV. The column names match
 * Xero's template, so this is the data shape a later Xero API integration
 * would post (see lib/server/xero.ts).
 */
export async function GET(req: Request) {
  const auth = await apiUser({ admin: true });
  if ("error" in auth) return auth.error;
  const url = new URL(req.url);
  let q = supabaseAdmin().from("orders")
    .select("number, paid_at, vat_rate, currency, profiles(full_name, email, company), order_items(quantity, unit_pence, config, price_breakdown, products(name, slug))")
    .eq("paid", true).order("paid_at");
  if (url.searchParams.get("from")) q = q.gte("paid_at", url.searchParams.get("from")!);
  if (url.searchParams.get("to")) q = q.lte("paid_at", url.searchParams.get("to")! + "T23:59:59");
  const { data } = await q;

  const rows = (data ?? []).flatMap((o: any) => {
    const date = new Date(o.paid_at).toLocaleDateString("en-GB");
    const contact = o.profiles?.company || o.profiles?.full_name || o.profiles?.email;
    return o.order_items.flatMap((it: any) => {
      const base = { ContactName: contact, EmailAddress: o.profiles?.email, InvoiceNumber: `DH${o.number}`, InvoiceDate: date, DueDate: date, AccountCode: "200", TaxType: Number(o.vat_rate) > 0 ? "20% (VAT on Income)" : "No VAT", Currency: o.currency };
      const lines = [{ ...base, InventoryItemCode: it.products.slug, Description: `${it.products.name} ${it.config.w_mm}x${it.config.h_mm}mm`, Quantity: it.quantity, UnitAmount: (it.unit_pence / 100).toFixed(2) }];
      if (it.price_breakdown?.setup) lines.push({ ...base, InventoryItemCode: "setup", Description: "Setup", Quantity: 1, UnitAmount: (it.price_breakdown.setup / 100).toFixed(2) });
      return lines;
    });
  });
  return new Response(Papa.unparse(rows), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="xero-sales-invoices.csv"` },
  });
}
