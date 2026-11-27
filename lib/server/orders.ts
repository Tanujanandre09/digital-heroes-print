import "server-only";
import crypto from "node:crypto";
import Stripe from "stripe";
import type { DesignDoc } from "../types";
import { createProof } from "./engine";
import { emails, sendEmail } from "./email";
import { supabaseAdmin } from "./supabase";

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const stripe = () => (process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null);

/** Razorpay credentials. Razorpay is used when configured (it onboards Indian businesses directly; Stripe India is invite-only). */
export const razorpay = () =>
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? { keyId: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET }
    : null;

/** Creates a Razorpay order for the server-computed total and stores its id on our order. */
export async function razorpayOrderFor(orderId: string) {
  const r = razorpay();
  if (!r) throw new Error("Razorpay is not configured");
  const sb = supabaseAdmin();
  const { data: o } = await sb.from("orders").select("id, number, total_pence, currency, payment_ref, paid").eq("id", orderId).single();
  if (!o) throw new Error("Order not found");
  if (o.payment_ref?.startsWith("order_")) return o.payment_ref as string; // reuse while unpaid
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${r.keyId}:${r.secret}`).toString("base64"),
      "Content-Type": "application/json",
    },
    // Amount is in the currency's minor unit (paise / pence), exactly as stored.
    body: JSON.stringify({ amount: o.total_pence, currency: o.currency, receipt: `DH${o.number}`, notes: { order_id: o.id } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.id) throw new Error(`Razorpay order failed: ${body?.error?.description ?? res.status}`);
  await sb.from("orders").update({ payment_ref: body.id }).eq("id", o.id);
  return body.id as string;
}

/** Razorpay signs order_id|payment_id with the key secret; compare in constant time. */
export function verifyRazorpaySignature(rzpOrderId: string, paymentId: string, signature: string) {
  const r = razorpay();
  if (!r) return false;
  const expected = crypto.createHmac("sha256", r.secret).update(`${rzpOrderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Returns where to send the customer to pay. Priority: Razorpay (our pay page
 * opens Razorpay Checkout), then Stripe (hosted Checkout page). With neither
 * configured (demo mode) the order is marked paid straight away so the full
 * flow can be tested.
 */
export async function startPayment(orderId: string): Promise<string> {
  const sb = supabaseAdmin();
  const { data: o } = await sb.from("orders").select("id, number, total_pence, currency, paid, profiles(email), order_items(quantity, products(name))").eq("id", orderId).single();
  if (!o) throw new Error("Order not found");
  if (o.paid) return `/dashboard/orders/${o.id}`;
  if (razorpay()) {
    await razorpayOrderFor(o.id);
    return `/dashboard/orders/${o.id}/pay`;
  }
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
