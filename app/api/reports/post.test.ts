import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { staffDirectory } from "@/db/staff";
import { signSession } from "@/lib/session";
import { POST } from "./route";

const origin = "https://reserve.test";

async function rejected(headers: Record<string, string>, status: number, error: string) {
  const response = await POST(new NextRequest(origin + "/api/reports", { method: "POST", headers, body: "{}" }));
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { error });
}

test("foreign origin is rejected before authentication", () =>
  rejected({ origin: "https://foreign.test" }, 403, "Request blocked."));

test("missing session is rejected before content type", () =>
  rejected({ origin }, 401, "Sign in to log reports."));

test("authenticated staff must send JSON", async t => {
  const member = { id: "ab5b60b8-e900-4d2f-a55d-b6e268147ccc", name: "Asha" };
  const secret = process.env.SESSION_SECRET = "s".repeat(32);
  t.mock.method(staffDirectory, "getStaff", async () => member);
  const cookie = "staff_session=" + signSession(member, secret);
  await rejected({ origin, cookie, "content-type": "text/plain" }, 400, "Expected JSON.");
});
