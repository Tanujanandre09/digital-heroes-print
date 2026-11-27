import { notFound, redirect } from "next/navigation";
import { RazorpayCheckout } from "@/components/RazorpayCheckout";
import { money } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import { razorpay, razorpayOrderFor } from "@/lib/server/orders";
import { supabaseServer } from "@/lib/server/supabase";

export const metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

/** Payment step for Razorpay: opens Razorpay Checkout for an unpaid order owned by this customer. */
export default async function PayPage({ params }: { params: { id: string } }) {
  const s = await requireUser(`/dashboard/orders/${params.id}/pay`);
  const r = razorpay();
  if (!r) redirect(`/dashboard/orders/${params.id}`);
  const { data: o } = await supabaseServer()
    .from("orders").select("id, number, user_id, paid, total_pence, currency, order_items(quantity, products(name))")
    .eq("id", params.id).maybeSingle();
  if (!o || o.user_id !== s.id) notFound();
  if (o.paid) redirect(`/dashboard/orders/${o.id}`);
  const rzpOrderId = await razorpayOrderFor(o.id);
  const item = (o.order_items as any[])[0];

  return (
    <div className="mx-auto max-w-md px-4 pt-12">
      <div className="panel crop">
        <p className="text-sm text-slate">Order DH{o.number}</p>
        <h1 className="mt-1 text-2xl font-bold">Pay {money(o.total_pence, o.currency)}</h1>
        <p className="mt-2 text-sm text-slate">{item?.products?.name} × {item?.quantity?.toLocaleString()} · total includes tax</p>
        <RazorpayCheckout
          keyId={r!.keyId}
          orderId={o.id}
          rzpOrderId={rzpOrderId}
          amount={o.total_pence}
          currency={o.currency}
          description={`Order DH${o.number}`}
          email={s.email}
          name={s.full_name ?? ""}
        />
        <p className="mt-4 text-xs text-slate">Payments are processed securely by Razorpay. Card details never reach our servers.</p>
      </div>
    </div>
  );
}
