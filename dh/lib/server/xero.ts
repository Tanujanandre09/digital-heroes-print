import "server-only";

/**
 * Accounting path (§05, §14). Orders are stored with everything Xero's
 * Invoices API needs; this mapper produces that payload. Switching on the
 * live integration means adding OAuth (xero-node) and POSTing toXeroInvoice()
 * from finalizeOrder(). Until then, /api/admin/export produces the same data
 * as Xero's CSV import format.
 */
export function toXeroInvoice(o: {
  number: number; paid_at: string; currency: string; vat_rate: number;
  contact: { name: string; email: string };
  items: { code: string; description: string; quantity: number; unit_pence: number }[];
}) {
  return {
    Type: "ACCREC",
    Contact: { Name: o.contact.name, EmailAddress: o.contact.email },
    InvoiceNumber: `DH${o.number}`,
    Date: o.paid_at.slice(0, 10),
    DueDate: o.paid_at.slice(0, 10),
    CurrencyCode: o.currency,
    LineAmountTypes: "Exclusive",
    Status: "AUTHORISED",
    LineItems: o.items.map((i) => ({
      ItemCode: i.code, Description: i.description, Quantity: i.quantity,
      UnitAmount: i.unit_pence / 100, AccountCode: "200", TaxType: o.vat_rate > 0 ? "OUTPUT2" : "NONE",
    })),
  };
}
