import { z } from "zod";
import { apiUser } from "@/lib/server/auth";
import { notFound, orderFor } from "@/lib/server/access";
import { finalizeOrder, verifyRazorpaySignature } from "@/lib/server/orders";

export const maxDuration = 60;

const body = z.object({
  order_id: z.string().uuid(),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

/**
 * Called by the browser after Razorpay Checkout succeeds. The order is only
 * marked paid if the HMAC signature checks out and the Razorpay order id is
 * the one we created for this order.
 */
export async function POST(req: Request) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Payment details missing." }, { status: 400 });
  const b = parsed.data;
  const order = await orderFor(b.order_id, auth.session);
  if (!order || order.user_id !== auth.session.id) return notFound();
  if (order.paid) return Response.json({ ok: true });
  if (order.payment_ref !== b.razorpay_order_id || !verifyRazorpaySignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature))
    return Response.json({ error: "Payment could not be verified." }, { status: 400 });
  await finalizeOrder(order.id, b.razorpay_payment_id);
  return Response.json({ ok: true });
}
