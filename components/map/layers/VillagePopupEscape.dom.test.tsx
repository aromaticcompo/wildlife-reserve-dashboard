import assert from "node:assert/strict";
import { test, mock, before } from "node:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { VILLAGES } from "@/data/geo";
import {
  FakeMap,
  fireVillageEvent,
  flush,
  makeReport,
  makeReportDetail,
  navigation,
  resetFakeMaps,
  setSearch,
  stubFetch,
} from "@/test/dom/fakes";
import { MapContext } from "../context";

mock.module("next/navigation", { namedExports: navigation });

let VillagePopup: typeof import("./VillagePopup").VillagePopup;
let ReportsPanel: typeof import("@/components/reports/ReportsPanel").ReportsPanel;

before(async () => {
  ({ VillagePopup } = await import("./VillagePopup"));
  ({ ReportsPanel } = await import("@/components/reports/ReportsPanel"));
});

test("8. Escape inside an open village popup closes the popup and leaves report detail open", async (t) => {
  t.after(() => {
    cleanup();
    resetFakeMaps();
    setSearch("");
  });

  const report = makeReport({
    id: "00000000-0000-4000-8000-000000000008",
    village: VILLAGES[0].id,
    summary: "Synthetic report detail eight.",
  });
  setSearch(`?report=${report.id}`);

  stubFetch(t, {
    "/api/reports": [{ body: { reports: [report] } }],
    [`/api/reports/${report.id}`]: [{ body: { report: makeReportDetail(report) } }],
  });

  const fakeMap = new FakeMap();
  // Next delegates events to document. React must listen there before the
  // panel effect so stopPropagation alone cannot block the panel's Escape.
  render(
    <html>
      <body>
        <MapContext value={fakeMap.asMap()}>
          <VillagePopup staff={false} />
          <h2 id="reports-heading" tabIndex={-1}>
            Reports
          </h2>
          <ReportsPanel staff={null} />
        </MapContext>
      </body>
    </html>,
    { container: document },
  );
  await flush();

  assert.ok(screen.getByText("Synthetic report detail eight."));

  act(() => {
    fireVillageEvent(fakeMap, "click", 0);
  });
  assert.ok(screen.getByRole("dialog", { name: VILLAGES[0].name }));

  const popupLink = screen.getByRole("link", { name: "Show in reports" });
  act(() => {
    popupLink.focus();
  });

  fireEvent.keyDown(popupLink, { key: "Escape" });

  assert.ok(!screen.queryByRole("dialog"), "Escape should close the popup");
  assert.equal(window.location.search, `?report=${report.id}`);
  assert.ok(screen.getByText("Synthetic report detail eight."));
});
