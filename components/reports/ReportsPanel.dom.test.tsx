import assert from "node:assert/strict";
import { test, mock, before, after } from "node:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { VILLAGES } from "@/data/geo";
import {
  flush,
  makeReport,
  makeReportDetail,
  navigation,
  setSearch,
  stubFetch,
} from "@/test/dom/fakes";

mock.module("next/navigation", { namedExports: navigation });

let ReportsPanel: typeof import("./ReportsPanel").ReportsPanel;

before(async () => {
  ({ ReportsPanel } = await import("./ReportsPanel"));
});

after(() => {
  cleanup();
});

test("6. Retry reloads failed report list and report detail requests", async (t) => {
  t.after(() => {
    cleanup();
    setSearch("");
  });
  setSearch("");

  const report = makeReport({
    id: "00000000-0000-4000-8000-000000000006",
    village: VILLAGES[0].id,
    summary: "Synthetic perimeter observation six.",
  });
  const detail = makeReportDetail(report);
  const detailUrl = `/api/reports/${report.id}`;

  const { calls } = stubFetch(t, {
    "/api/reports": [{ status: 500 }, { status: 200, body: { reports: [report] } }],
    [detailUrl]: [{ status: 500 }, { status: 200, body: { report: detail } }],
  });

  render(
    <>
      <h2 id="reports-heading" tabIndex={-1}>
        Reports
      </h2>
      <ReportsPanel staff={null} />
    </>,
  );
  await flush();

  assert.match(screen.getByRole("alert").textContent ?? "", /Couldn’t load report data/);
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await flush();

  const rowButton = screen.getByRole("button", { name: new RegExp(VILLAGES[0].name) });
  fireEvent.click(rowButton);
  await flush();

  assert.match(screen.getByRole("alert").textContent ?? "", /Couldn’t load report data/);
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await flush();

  assert.equal(screen.queryByRole("alert"), null);
  assert.ok(screen.getByText("Synthetic perimeter observation six."));
  assert.equal(calls.filter((call) => call.url === "/api/reports").length, 2);
  assert.equal(calls.filter((call) => call.url === detailUrl).length, 2);
});

test("7. Closing report detail restores focus to the trigger row or fallback control", async (t) => {
  t.after(() => {
    cleanup();
    setSearch("");
  });
  setSearch("");

  const first = makeReport({
    id: "00000000-0000-4000-8000-000000000071",
    village: VILLAGES[0].id,
    species: "tiger",
    summary: "Synthetic observation seventy-one.",
  });
  const second = makeReport({
    id: "00000000-0000-4000-8000-000000000072",
    village: VILLAGES[1].id,
    species: "leopard",
    summary: "Synthetic observation seventy-two.",
  });

  stubFetch(t, {
    "/api/reports": [{ body: { reports: [first, second] } }],
    [`/api/reports/${first.id}`]: [{ body: { report: makeReportDetail(first) } }],
    [`/api/reports/${second.id}`]: [{ body: { report: makeReportDetail(second) } }],
  });

  render(
    <>
      <h2 id="reports-heading" tabIndex={-1}>
        Reports
      </h2>
      <ReportsPanel staff={null} />
    </>,
  );
  await flush();

  const secondRow = screen.getByRole("button", { name: new RegExp(VILLAGES[1].name) });
  fireEvent.click(secondRow);
  await flush();
  fireEvent.click(screen.getByRole("button", { name: "Back to reports" }));
  assert.ok(document.activeElement === secondRow, "Back should focus the second row");

  const firstRow = screen.getByRole("button", { name: new RegExp(VILLAGES[0].name) });
  fireEvent.click(firstRow);
  await flush();
  fireEvent.keyDown(document, { key: "Escape" });
  assert.ok(document.activeElement === firstRow, "Escape should focus the first row");

  cleanup();
  await Promise.resolve();
  setSearch(`?report=${first.id}`);
  render(
    <>
      <h2 id="reports-heading" tabIndex={-1}>
        Reports
      </h2>
      <ReportsPanel staff={null} />
    </>,
  );
  await flush();
  fireEvent.click(screen.getByRole("button", { name: "Back to reports" }));
  assert.ok(
    document.activeElement === screen.getByRole("button", { name: "Show filters" }),
    "Shared detail should return focus to Show filters",
  );

  cleanup();
  await Promise.resolve();
  setSearch("");
  mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  try {
    stubFetch(t, {
      "/api/reports": [{ body: { reports: [first] } }, { body: { reports: [] } }],
      [`/api/reports/${first.id}`]: [{ body: { report: makeReportDetail(first) } }],
    });

    render(
      <>
        <h2 id="reports-heading" tabIndex={-1}>
          Reports
        </h2>
        <ReportsPanel staff={null} />
      </>,
    );
    await flush();

    const vanishingRow = screen.getByRole("button", { name: new RegExp(VILLAGES[0].name) });
    fireEvent.click(vanishingRow);
    await flush();

    act(() => {
      mock.timers.tick(10_000);
    });
    await flush();
    assert.equal(vanishingRow.isConnected, false);

    fireEvent.keyDown(document, { key: "Escape" });
    assert.ok(
      document.activeElement === screen.getByRole("button", { name: "Show filters" }),
      "Removed row should fall back to Show filters",
    );
    cleanup();
    await Promise.resolve();
  } finally {
    mock.timers.reset();
  }

  setSearch(`?report=${first.id}`);
  stubFetch(t, {
    "/api/reports": [{ body: { reports: [first] } }],
    [`/api/reports/${first.id}`]: [{ body: { report: makeReportDetail(first) } }],
  });
  render(
    <>
      <h2 id="reports-heading" tabIndex={-1}>
        Reports
      </h2>
      <ReportsPanel staff={{ id: "staff-1", name: "Synthetic Ranger" }} />
    </>,
  );
  await flush();

  act(() => {
    setSearch("?log=1");
  });
  assert.ok(
    document.activeElement === screen.getByRole("heading", { name: "Reports" }),
    "Opening the log should return focus to the reports heading",
  );
});
