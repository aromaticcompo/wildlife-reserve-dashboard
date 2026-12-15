"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { claimStep, findStaffByName, recentFailures, recordAttempt } from "@/db/staff";
import { cookieName, cookieOptions, sessionSecret } from "@/lib/auth";
import { signSession } from "@/lib/session";
import { checkCode } from "@/lib/totp";

export async function signIn(_prev: string, data: FormData) {
  const name = String(data.get("name") ?? "").trim();
  const key = name.toLowerCase();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const failures = await recentFailures(key, ip);
  if (failures.name >= 5 || failures.ip >= 20) {
    return "Too many tries. Wait 15 minutes and try again.";
  }

  const secret = sessionSecret();
  const staff = await findStaffByName(name);
  const step = checkCode(staff?.totpSecret ?? "A".repeat(32), String(data.get("code") ?? ""));
  if (!staff || step === null || !(await claimStep(staff.id, step))) {
    await recordAttempt(key, ip, false);
    return "That name and code don't match. Check the code in your authenticator app and try again.";
  }

  await recordAttempt(key, ip, true);
  (await cookies()).set(cookieName, signSession(staff, secret), cookieOptions);
  redirect("/");
}

export async function signOut() {
  (await cookies()).delete(cookieName);
  redirect("/");
}
