import "server-only";
import Stripe from "stripe";
import type { DesignDoc } from "../types";
import { createProof } from "./engine";
import { emails, sendEmail } from "./email";
import { supabaseAdmin } from "./supabase";

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const stripe = () => (process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null);

/**
 * Returns where to send the customer to pay. With Stripe configured that's a
 * hosted Checkout page; without it (demo mode) the order is marked paid
 * straight away so the full flow can be tested.
 */
export async function startPayment(orderId: string): Promise<string> {
  const sb = supabaseAdmin();
  const { data: o } = await sb.from("orders").select("id, number, total_pence, currency, paid, profiles(email), order_items(quantity, products(name))").eq("id", orderId).single();
  if (!o) throw new Error("Order not found");
  if (o.paid) return `/dashboard/orders/${o.id}`;
  const s = stripe();
  if (!s) {
    await finalizeOrder(o.id, "demo-checkout");
    return `/dashboard/orders/${o.id}?paid=1`;
  }
  const item = (o.order_items as any[])[0];
  const session = await s.checkout.sessions.create({
    mode: "payment",
    customer_email: (o.profiles as any)?.email,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: o.currency.toLowerCase(),
        unit_amount: o.total_pence,
        product_data: { name: `Order DH${o.number}: ${item?.products?.name ?? "Print"} × ${item?.quantity ?? 1}`, description: "Total includes VAT" },
      },
    }],
    metadata: { order_id: o.id },
    success_url: `${site()}/dashboard/orders/${o.id}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site()}/dashboard/orders/${o.id}?cancelled=1`,
  });
  await sb.from("orders").update({ payment_ref: session.id }).eq("id", o.id);
  return session.url!;
}

/** Idempotent: safe to call from the webhook and the success redirect. */
export async function finalizeOrder(orderId: string, paymentRef: string) {
  const sb = supabaseAdmin();
  const { data: claimed } = await sb.from("orders")
    .update({ paid: true, paid_at: new Date().toISOString(), payment_ref: paymentRef, stage: "order" })
    .eq("id", orderId).eq("paid", false).select("id, number, user_id, reorder_of").maybeSingle();
  if (!claimed) return; // already finalised
  await sb.from("stage_events").insert({ order_id: orderId, from_stage: "quote", to_stage: "order", note: "Payment received" });

  const { data: p } = await sb.from("profiles").select("email").eq("id", claimed.user_id).single();
  if (p) {
    const m = emails.orderPlaced(claimed.number, orderId);
    await sendEmail(p.email, m.subject, m.text);
  }

  let src: number | null = null;
  if (claimed.reorder_of) {
    const { data: s } = await sb.from("orders").select("number").eq("id", claimed.reorder_of).single();
    src = s?.number ?? null;
  }
  const { data: items } = await sb.from("order_items").select("id, artwork, preapproved").eq("order_id", orderId);
  for (const it of items ?? []) {
    await createProof(it.id, it.artwork as DesignDoc, null, it.preapproved ? { autoApprove: `Reorder of DH${src}: artwork approved previously` } : {});
  }
}

export async function verifyStripeReturn(orderId: string, sessionId: string) {
  const s = stripe();
  if (!s) return;
  const session = await s.checkout.sessions.retrieve(sessionId);
  if (session.payment_status === "paid" && session.metadata?.order_id === orderId) await finalizeOrder(orderId, session.id);
}
