import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { staffDirectory } from "@/db/staff";
import { readSession, sessionSeconds } from "./session";

export const cookieName = "staff_session";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: sessionSeconds,
} as const;

export function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return secret;
}

export async function currentStaff() {
  const value = (await cookies()).get(cookieName)?.value;
  if (!value || (process.env.SESSION_SECRET?.length ?? 0) < 32) return null;
  await io(); // readSession reads the clock; keep it at request time.
  return readSession(value, sessionSecret());
}

export async function requireStaff(request: NextRequest) {
  const value = request.cookies.get(cookieName)?.value;
  if (!value) return null;
  const staff = readSession(value, sessionSecret());
  return staff ? staffDirectory.getStaff(staff.id) : null;
}

export function sameOrigin(request: NextRequest) {
  return request.headers.get("origin") === request.nextUrl.origin;
}
