import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/auth";
import { SignInForm } from "./SignInForm";

export default function SignIn() {
  return <Suspense fallback={null}><SignInPage /></Suspense>;
}

async function SignInPage() {
  if (await currentStaff()) redirect("/");
  return (
    <main className="mx-auto my-10 w-full max-w-[360px] border border-rule border-t-4 border-t-forest-900 bg-panel p-5 text-text">
      <h1 className="text-xl font-semibold text-forest-900">Staff sign-in</h1>
      <p className="mt-2 text-sm text-muted">Visitors can view everything without signing in.</p>
      <SignInForm />
      <Link className="text-forest-800 underline" href="/">Back to the dashboard</Link>
    </main>
  );
}
