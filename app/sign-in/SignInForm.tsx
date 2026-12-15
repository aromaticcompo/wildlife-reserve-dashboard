"use client";

import { useActionState } from "react";
import { signIn } from "./actions";

const input = "mt-1 block min-h-11 w-full rounded border border-border px-3 focus:outline-2 focus:outline-forest-700";

export function SignInForm() {
  const [error, action, pending] = useActionState(signIn, "");
  return (
    <form action={action} className="my-5 grid gap-4">
      <label>Name
        <input className={input} name="name" autoComplete="username" required />
      </label>
      <label>Code
        <input className={input} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={pending} className="min-h-11 rounded bg-forest-800 font-semibold text-panel disabled:opacity-60">
        Sign in
      </button>
    </form>
  );
}
