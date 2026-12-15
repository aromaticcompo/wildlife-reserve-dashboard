import { createHmac, timingSafeEqual } from "node:crypto";
import type { StaffRef } from "./types";

export const sessionSeconds = 12 * 60 * 60;

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function signSession({ id, name }: StaffRef, secret: string, now = Date.now()) {
  const exp = now + sessionSeconds * 1000;
  const payload = Buffer.from(JSON.stringify({ id, name, exp })).toString("base64url");
  return payload + "." + signature(payload, secret);
}

export function readSession(value: string, secret: string, now = Date.now()): StaffRef | null {
  if (!/^[\w-]+\.[\w-]{43}$/.test(value)) return null;
  const [payload, mac] = value.split(".");
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(signature(payload, secret)))) return null;
  try {
    const { id, name, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof id !== "string" || !id || typeof name !== "string" || !name.trim() ||
        !Number.isSafeInteger(exp) || exp <= now) return null;
    return { id, name };
  } catch {
    return null;
  }
}
