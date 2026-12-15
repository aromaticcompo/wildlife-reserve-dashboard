"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { claimStep, findStaffByName, recentFailures, recordAttempt } from "@/db/staff";
import { cookieName, cookieOptions, sessionSecret } from "@/lib/auth";
import { sql } from "@/lib/db";
import { signSession } from "@/lib/session";
import { checkCode } from "@/lib/totp";

export async function signIn(_prev: string, data: FormData) {
  const name = String(data.get("name") ?? "").trim();
  const key = name.toLowerCase();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const result = await sql().begin(async (tx) => {
    // One sign-in per name and per IP at a time, so a burst can't pass the limits.
    // Don't wait for the lock: waiting would hold a pooled connection.
    const [lock] = await tx<{ name: boolean; ip: boolean }[]>`select
      pg_try_advisory_xact_lock(hashtextextended('sign-in:' || ${key}, 0)) as name,
      pg_try_advisory_xact_lock(hashtextextended('sign-in-ip:' || ${ip}, 0)) as ip`;
    if (!lock.name || !lock.ip) return "Another sign-in is in progress. Try again in a few seconds.";
    const failures = await recentFailures(key, ip, tx);
    if (failures.name >= 5 || failures.ip >= 20) {
      return "Too many tries. Wait 15 minutes and try again.";
    }

    const secret = sessionSecret();
    const staff = await findStaffByName(name, tx);
    const step = checkCode(staff?.totpSecret ?? "A".repeat(32), String(data.get("code") ?? ""));
    if (!staff || step === null || !(await claimStep(staff.id, step, tx))) {
      await recordAttempt(key, ip, false, tx);
      return "That name and code don't match. Check the code in your authenticator app and try again.";
    }

    await recordAttempt(key, ip, true, tx);
    return { staff, secret };
  });
  if (typeof result === "string") return result;

  (await cookies()).set(cookieName, signSession(result.staff, result.secret), cookieOptions);
  redirect("/");
}

export async function signOut() {
  (await cookies()).delete(cookieName);
  redirect("/");
}
