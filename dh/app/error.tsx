"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 pt-20 text-center">
      <h1 className="text-3xl font-extrabold">That didn't load</h1>
      <p className="mt-3 text-slate">Check your connection and try again. If it keeps happening, email us your order number.</p>
      <button className="btn-primary mt-6" onClick={reset}>Try again</button>
    </div>
  );
}
