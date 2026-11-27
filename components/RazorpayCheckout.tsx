"use client";
import { useEffect, useState } from "react";

declare global {
  interface Window { Razorpay?: any }
}

function loadScript() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

/** Opens Razorpay Checkout, then has the server verify the payment signature before the order is marked paid. */
export function RazorpayCheckout(p: {
  keyId: string; orderId: string; rzpOrderId: string; amount: number; currency: string;
  description: string; email: string; name: string;
}) {
  const [state, setState] = useState<"idle" | "open" | "verifying" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);

  async function pay() {
    setMsg(null);
    if (!(await loadScript())) {
      setState("error");
      return setMsg("Couldn't load the payment window. Check your connection and try again.");
    }
    setState("open");
    const rzp = new window.Razorpay({
      key: p.keyId,
      order_id: p.rzpOrderId,
      amount: p.amount,
      currency: p.currency,
      name: "Digital Heroes Print",
      description: p.description,
      prefill: { email: p.email, name: p.name },
      theme: { color: "#D4006F" },
      handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        setState("verifying");
        const res = await fetch("/api/payments/razorpay/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_id: p.orderId, ...resp }),
        });
        const d = await res.json().catch(() => ({}));
        if (res.ok) window.location.href = `/dashboard/orders/${p.orderId}?paid=1`;
        else { setState("error"); setMsg(d.error ?? "We couldn't confirm the payment. If money left your account, contact us with your order number."); }
      },
      modal: { ondismiss: () => { setState("idle"); setMsg("Payment window closed. Your order is saved; pay when you're ready."); } },
    });
    rzp.on("payment.failed", (e: any) => { setState("error"); setMsg(e?.error?.description ?? "Payment failed. Try again or use another method."); });
    rzp.open();
  }

  // Open automatically on arrival; the button stays as a retry.
  useEffect(() => { pay(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  return (
    <div className="mt-6">
      <button className="btn-primary w-full" onClick={pay} disabled={state === "open" || state === "verifying"}>
        {state === "verifying" ? "Confirming payment" : state === "open" ? "Payment window open" : "Pay now"}
      </button>
      {msg && <p role="status" className={`mt-3 text-sm ${state === "error" ? "text-magenta-dark" : "text-slate"}`}>{msg}</p>}
    </div>
  );
}
