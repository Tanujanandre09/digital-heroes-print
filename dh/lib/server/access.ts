import "server-only";
import type { Session } from "./auth";
import { supabaseAdmin } from "./supabase";

/** Loads an order for a customer (own orders only) or an admin (any order). */
export async function orderFor(id: string, s: Session) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabaseAdmin().from("orders").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  if (data.user_id !== s.id && s.role !== "admin") return null;
  return data;
}

export const notFound = () => Response.json({ error: "Order not found." }, { status: 404 });
