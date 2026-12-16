import assert from "node:assert/strict";
import { afterEach, before, mock, test, type TestContext } from "node:test";
import { act, cleanup, render, screen } from "@testing-library/react";
import { flush, makeReportDetail, navigation, setSearch } from "@/test/dom/fakes";

mock.module("next/navigation", { namedExports: navigation });

let ReportsPanel: typeof import("./ReportsPanel").ReportsPanel;

before(async () => {
  ({ ReportsPanel } = await import("./ReportsPanel"));
});

afterEach(async () => {
  cleanup();
  await Promise.resolve();
  setSearch("");
});

const a = makeReportDetail({ summary: "Observation A" });
const b = makeReportDetail({ id: "00000000-0000-4000-8000-000000000002", summary: "Observation B" });

async function openFirst(t: TestContext, first: Response, second: Promise<Response>) {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = String(input);
    requests.push(url);
    if (url === "/api/reports") return Response.json({ reports: [] });
    if (url === `/api/reports/${a.id}`) return first;
    if (url === `/api/reports/${b.id}`) return second;
    throw new Error(`Unexpected request ${url}`);
  });
  setSearch(`?report=${a.id}`);
  render(<ReportsPanel staff={null} />);
  await flush();
  return requests;
}

test("switching from loaded A hides its details while B loads and then shows B's 404", async (t) => {
  const pending = Promise.withResolvers<Response>();
  const requests = await openFirst(t, Response.json({ report: a }), pending.promise);
  assert.ok(screen.getByText(a.summary));

  act(() => setSearch(`?report=${b.id}`));
  await flush();
  assert.ok(requests.includes(`/api/reports/${b.id}`));
  assert.equal(screen.queryByText(a.summary), null);
  assert.equal(screen.queryByRole("alert"), null);

  pending.resolve(new Response(null, { status: 404 }));
  await flush();
  assert.equal(screen.getByRole("alert").textContent, "Report not found");
  assert.equal(screen.queryByText(a.summary), null);
});

test("A's 404 does not carry over to loaded B", async (t) => {
  await openFirst(t, new Response(null, { status: 404 }), Promise.resolve(Response.json({ report: b })));
  assert.equal(screen.getByRole("alert").textContent, "Report not found");

  act(() => setSearch(`?report=${b.id}`));
  await flush();
  assert.ok(screen.getByText(b.summary));
  assert.equal(screen.queryByRole("alert"), null);
});
