import assert from "node:assert/strict";
import test from "node:test";
import { checkCode, decodeBase32, encodeBase32, newSecret, totp } from "./totp";

const secret = encodeBase32(Buffer.from("12345678901234567890"));

test("RFC 6238 SHA-1 vectors reduced to six digits", () => {
  for (const [seconds, digits] of [
    [59, "287082"], [1111111109, "081804"], [1111111111, "050471"],
    [1234567890, "005924"], [2000000000, "279037"],
  ] as const) {
    assert.equal(totp(secret, Math.floor(seconds / 30)), digits);
  }
});

test("base32 round trips including partial groups", () => {
  assert.equal(encodeBase32(Buffer.from("foo")), "MZXW6");
  for (let n = 1; n <= 20; n++) {
    const bytes = Buffer.alloc(n, 253);
    assert.deepEqual(decodeBase32(encodeBase32(bytes)), bytes);
  }
  assert.equal(decodeBase32(newSecret()).length, 20);
});

test("accepts only adjacent and current steps, including spaced codes", () => {
  for (const step of [98, 99, 100, 101, 102]) {
    const code = totp(secret, step);
    assert.equal(checkCode(secret, code.slice(0, 3) + " " + code.slice(3), 3_000_000),
      Math.abs(step - 100) <= 1 ? step : null);
  }
  for (const code of ["12345", "abcdef", "1234567"]) assert.equal(checkCode(secret, code), null);
});

for (const offset of [0, -1, 1, -2, 2]) {
  test(`checkCode ${Math.abs(offset) <= 1 ? "matches" : "rejects"} step offset ${offset}`, () => {
    const current = 123456;
    const step = current + offset;
    assert.equal(checkCode(secret, totp(secret, step), current * 30_000),
      Math.abs(offset) <= 1 ? step : null);
  });
}
