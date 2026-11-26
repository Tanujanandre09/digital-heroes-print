import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { getSession } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: { default: "Digital Heroes Print", template: "%s · Digital Heroes Print" },
  description: "Labels, race numbers, MTB boards, stamps, trophies and laser-cut work. Priced instantly, proofed online, printed in-house.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#EDEFF1" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession().catch(() => null);
  return (
    <html lang="en-GB">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Unbounded:wght@500;700;800&display=swap"
        />
      </head>
      <body className="min-h-screen">
        <Nav session={session ? { email: session.email, role: session.role } : null} />
        <main>{children}</main>
        <footer className="mx-auto mt-24 max-w-6xl px-4 pb-12 text-sm text-slate sm:px-6">
          <div className="border-t border-rule pt-6">
            Digital Heroes Print. Six divisions, one press room. Prices include VAT.
          </div>
        </footer>
      </body>
    </html>
  );
}
