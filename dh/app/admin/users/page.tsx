import { Action } from "@/components/Action";
import { getSession } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/server/supabase";

export const metadata = { title: "Users" };

export default async function Users({ searchParams }: { searchParams: { q?: string } }) {
  const me = await getSession();
  let q = supabaseAdmin().from("profiles").select("id, email, full_name, company, role, created_at, orders(count)").order("created_at", { ascending: false }).limit(200);
  if (searchParams.q) { const t = searchParams.q.replace(/[%,()]/g, ""); q = q.or(`email.ilike.%${t}%,full_name.ilike.%${t}%,company.ilike.%${t}%`); }
  const { data: users } = await q;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-extrabold">Users</h1>
        <form method="get"><input name="q" defaultValue={searchParams.q} placeholder="Search users" className="field" aria-label="Search users" /></form>
      </div>
      <div className="panel mt-6 overflow-x-auto !p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-rule text-left text-slate"><tr><th className="p-3 font-medium">Name</th><th className="font-medium">Email</th><th className="font-medium">Orders</th><th className="font-medium">Joined</th><th className="font-medium">Role</th><th /></tr></thead>
          <tbody className="divide-y divide-rule">
            {(users ?? []).map((u: any) => (
              <tr key={u.id}>
                <td className="p-3">{u.full_name || "No name"}{u.company ? <span className="block text-xs text-slate">{u.company}</span> : null}</td>
                <td>{u.email}</td>
                <td className="tabular">{u.orders?.[0]?.count ?? 0}</td>
                <td className="tabular">{new Date(u.created_at).toLocaleDateString("en-GB")}</td>
                <td className="capitalize">{u.role}</td>
                <td className="p-3 text-right">
                  {u.id !== me?.id && (
                    <Action endpoint={`/api/admin/users/${u.id}`} body={{ role: u.role === "admin" ? "customer" : "admin" }}
                      label={u.role === "admin" ? "Make customer" : "Make admin"} className="btn-ghost btn-sm"
                      confirm={u.role === "admin" ? "Remove admin access?" : "Give this user full admin access?"} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
