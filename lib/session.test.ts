import assert from "node:assert/strict";
import test from "node:test";
import { readSession, signSession } from "./session";

const staff = { id: "ab5b60b8-e900-4d2f-a55d-b6e268147ccc", name: "Asha" };
const secret = "s".repeat(32);
const value = signSession(staff, secret, 0);

test("sessions expire after twelve hours and expose only the staff reference", () => {
  assert.deepEqual(readSession(value, secret, 43_199_999), staff);
  assert.equal(readSession(value, secret, 43_200_000), null);
});

test("rejects changed payloads, signatures, wrong keys and garbage", () => {
  const [payload, mac] = value.split(".");
  const other = signSession({ ...staff, name: "Other" }, secret, 0).split(".")[0];
  const changed = (mac[0] === "A" ? "B" : "A") + mac.slice(1);
  for (const bad of [other + "." + mac, payload + "." + changed, "", ".", "bad", "a.b", value + "."]) {
    assert.equal(readSession(bad, secret, 1), null);
  }
  assert.equal(readSession(value, "x".repeat(32), 1), null);
});
