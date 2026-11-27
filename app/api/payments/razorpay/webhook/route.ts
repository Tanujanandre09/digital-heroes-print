import crypto from "node:crypto";
import { finalizeOrder } from "@/lib/server/orders";
import { supabaseAdmin } from "@/lib/server/supabase";

export const maxDuration = 60;

/**
 * Backup confirmation from Razorpay's servers (in case the customer closes the
 * tab before the browser verification runs). Signed with RAZORPAY_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return new Response("Webhook not configured", { status: 400 });
  const raw = await req.text();
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const got = req.headers.get("x-razorpay-signature") ?? "";
  if (expected.length !== got.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(got)))
    return new Response("Bad signature", { status: 400 });

  const event = JSON.parse(raw);
  if (event.event === "payment.captured" || event.event === "order.paid") {
    const payment = event.payload?.payment?.entity;
    if (payment?.order_id) {
      const { data: o } = await supabaseAdmin().from("orders").select("id").eq("payment_ref", payment.order_id).eq("paid", false).maybeSingle();
      if (o) await finalizeOrder(o.id, payment.id);
    }
  }
  return new Response("ok");
}
