import { apiUser } from "@/lib/server/auth";
import { notFound, orderFor } from "@/lib/server/access";
import { startPayment } from "@/lib/server/orders";

export const maxDuration = 60;

/** Resume payment for an order still in the quote stage. */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const auth = await apiUser();
  if ("error" in auth) return auth.error;
  const order = await orderFor(params.id, auth.session);
  if (!order || order.user_id !== auth.session.id) return notFound();
  if (order.paid) return Response.json({ url: `/dashboard/orders/${order.id}` });
  return Response.json({ url: await startPayment(order.id) });
}
