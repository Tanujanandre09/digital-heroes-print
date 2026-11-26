import Link from "next/link";
export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 pt-20 text-center">
      <h1 className="text-3xl font-extrabold">Page not found</h1>
      <p className="mt-3 text-slate">The link may be old, or the order belongs to another account.</p>
      <Link href="/" className="btn-primary mt-6">Go to products</Link>
    </div>
  );
}
