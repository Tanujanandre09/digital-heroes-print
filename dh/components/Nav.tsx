"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/client/supabase";

export function Nav({ session }: { session: { email: string; role: string } | null }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const router = useRouter();
  const links = [
    { href: "/#products", label: "Products" },
    { href: "/gallery", label: "Gallery" },
    ...(session ? [{ href: "/dashboard", label: "My orders" }] : []),
    ...(session?.role === "admin" ? [{ href: "/admin", label: "Production" }] : []),
  ];
  async function signOut() {
    await supabaseBrowser().auth.signOut();
    router.push("/");
    router.refresh();
  }
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-stock/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-display text-[15px] font-bold" onClick={() => setOpen(false)}>
          <Mark /> Digital Heroes Print
        </Link>
        <nav className="hidden items-center gap-6 text-sm md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={path === l.href ? "font-semibold text-ink" : "text-slate hover:text-ink"}>
              {l.label}
            </Link>
          ))}
          {session ? (
            <button onClick={signOut} className="text-slate hover:text-ink">Sign out</button>
          ) : (
            <>
              <Link href="/login" className="text-slate hover:text-ink">Sign in</Link>
              <Link href="/signup" className="btn-primary btn-sm">Create account</Link>
            </>
          )}
        </nav>
        <button className="btn-ghost btn-sm md:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Close" : "Menu"}
        </button>
      </div>
      {open && (
        <nav className="border-t border-rule bg-stock px-4 pb-4 md:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block border-b border-rule py-3 text-base">
              {l.label}
            </Link>
          ))}
          {session ? (
            <button onClick={signOut} className="block py-3 text-base text-slate">Sign out</button>
          ) : (
            <div className="flex gap-3 pt-4">
              <Link href="/login" onClick={() => setOpen(false)} className="btn-ghost flex-1">Sign in</Link>
              <Link href="/signup" onClick={() => setOpen(false)} className="btn-primary flex-1">Create account</Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}

/** A registration target: the mark printers use to line up plates. */
function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
      <circle cx="11" cy="11" r="6" fill="none" stroke="#15181D" strokeWidth="1.5" />
      <path d="M11 1v20M1 11h20" stroke="#15181D" strokeWidth="1.5" />
      <circle cx="11" cy="11" r="2.5" fill="#D4006F" />
    </svg>
  );
}
