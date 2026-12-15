import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(bytes: Uint8Array) {
  let result = "", bits = 0, value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(value >>> bits) & 31];
    }
  }
  if (bits) result += alphabet[(value << (5 - bits)) & 31];
  return result;
}

export function decodeBase32(secret: string) {
  const bytes = [];
  let bits = 0, value = 0;
  for (const char of secret.toUpperCase().replace(/=+$/, "")) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error("Invalid base32 secret");
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  return Buffer.from(bytes);
}

export function newSecret() {
  return encodeBase32(randomBytes(20));
}

export function totp(secret: string, step: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac("sha1", decodeBase32(secret)).update(counter).digest();
  const number = hash.readUInt32BE(hash[19] & 15) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, "0");
}

export function checkCode(secret: string, code: string, now = Date.now()) {
  const digits = code.replaceAll(" ", "");
  if (!/^\d{6}$/.test(digits)) return null;
  const current = Math.floor(now / 30_000);
  const input = Buffer.from(digits);
  const steps = [current, current - 1, current + 1];
  const matches = steps.map((step) =>
    timingSafeEqual(input, Buffer.from(totp(secret, Math.max(0, step)))) && step >= 0
  );
  return steps[matches.indexOf(true)] ?? null;
}

export function otpauthUrl(name: string, secret: string) {
  return `otpauth://totp/Wildlife%20reserve:${encodeURIComponent(name)}?secret=${secret}&issuer=Wildlife%20reserve&algorithm=SHA1&digits=6&period=30`;
}
