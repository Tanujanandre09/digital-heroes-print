import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Sign in" };

export default function Page() {
  return (
    <div className="mx-auto max-w-md px-4 pt-12">
      <Suspense><AuthForm mode="login" /></Suspense>
    </div>
  );
}
