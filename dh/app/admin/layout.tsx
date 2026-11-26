import Link from "next/link";
import { requireAdmin } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin(); // server-side role check on every admin page
  const links = [["/admin", "Jobs"], ["/admin/reports", "Reports"], ["/admin/products", "Products"], ["/admin/users", "Users"]];
  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
      <nav className="flex gap-1 overflow-x-auto rounded-full bg-ink p-1 text-sm" aria-label="Production console">
        {links.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap rounded-full px-4 py-2 text-white/80 hover:bg-white/10 hover:text-white">{l}</Link>)}
      </nav>
      <div className="pt-6">{children}</div>
    </div>
  );
}
