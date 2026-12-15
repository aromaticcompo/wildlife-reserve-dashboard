import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { signSession } from "@/lib/session";
import { staffDirectory } from "@/db/staff";
import { PATCH } from "./route";

const secret = process.env.SESSION_SECRET = "s".repeat(32);
const origin = "https://reserve.test";
const id = "ab5b60b8-e900-4d2f-a55d-b6e268147ccc";
const member = { id, name: "Asha" };
const cookie = "staff_session=" + signSession(member, secret);

async function rejected(status: number, headers: Record<string, string>, reportId = id, body = "") {
  const request = new NextRequest(origin + "/api/reports/" + reportId + "/status", {
    method: "PATCH", headers, body,
  });
  const response = await PATCH(request, { params: Promise.resolve({ id: reportId }) });
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const { error } = await response.json();
  assert.equal(typeof error, "string");
  if (status === 403) assert.equal(error, "Request blocked.");
  if (status === 401) assert.equal(error, "Sign in to change reports.");
}

test("missing and foreign origins are blocked before authentication", async () => {
  await rejected(403, {});
  await rejected(403, { origin: "https://foreign.test", cookie });
});

test("missing and tampered sessions are rejected before database access", async () => {
  await rejected(401, { origin });
  await rejected(401, { origin, cookie: cookie + "x" });
});

test("validates report id, content type, JSON and workflow status", async (t) => {
  t.mock.method(staffDirectory, "getStaff", async () => member);
  await rejected(404, { origin, cookie }, "invalid");
  await rejected(400, { origin, cookie });
  for (const body of ["{", "null", '{"status":"invalid"}']) {
    await rejected(400, { origin, cookie, "content-type": "application/json" }, id, body);
  }
});
