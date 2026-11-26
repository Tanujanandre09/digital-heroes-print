import "server-only";

/**
 * Transactional email (§13). Uses Resend's HTTP API when RESEND_API_KEY is set;
 * otherwise logs, so local development and demos never fail on email.
 */
export async function sendEmail(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email:dev] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text }),
    });
    if (!res.ok) console.error("[email] send failed", res.status, await res.text());
  } catch (e) {
    console.error("[email] send failed", e);
  }
}

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "";

export const emails = {
  orderPlaced: (n: number, id: string) => ({
    subject: `Order DH${n} received`,
    text: `Thanks for your order DH${n}. Your first proof is ready to review:\n${site()}/dashboard/orders/${id}`,
  }),
  proofReady: (n: number, id: string, v: number) => ({
    subject: `Proof v${v} for DH${n} is ready`,
    text: `Proof v${v} is waiting for your approval. Nothing is printed until you approve it.\n${site()}/dashboard/orders/${id}`,
  }),
  proofApproved: (n: number, v: number) => ({
    subject: `Proof v${v} approved for DH${n}`,
    text: `Thanks. Proof v${v} is locked and your order is moving to production.`,
  }),
  stage: (n: number, id: string, stage: string) => ({
    subject: stage === "completed" ? `DH${n} is complete` : `DH${n} update: ${stage}`,
    text:
      stage === "completed"
        ? `Your order DH${n} is finished and on its way. Reorder any time from your dashboard:\n${site()}/dashboard/orders/${id}`
        : `Your order DH${n} has moved to ${stage}.\n${site()}/dashboard/orders/${id}`,
  }),
};
