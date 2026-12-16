import assert from "node:assert/strict";
import { test, mock, before, after } from "node:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { VILLAGES } from "@/data/geo";
import {
  FakeMap,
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
let HOVER_DELAY: number;
let ReportsPanel: typeof import("@/components/reports/ReportsPanel").ReportsPanel;

before(async () => {
  ({ VillagePopup, HOVER_DELAY } = await import("./VillagePopup"));
  ({ ReportsPanel } = await import("@/components/reports/ReportsPanel"));
});

after(() => {
  cleanup();
});

const HIT_LAYER = "village-hit-areas";

function fireVillageEvent(fakeMap: FakeMap, type: "mousemove" | "click", villageIndex: number) {
  const village = VILLAGES[villageIndex];
  const point = fakeMap.project(village.label);
  fakeMap.fire(
    type,
    {
      point,
      features: [{ properties: { id: village.id } }],
      type,
    },
    HIT_LAYER,
  );
}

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

test("9. Moving focus outside an open village popup closes it after the close timer", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => {
    cleanup();
    mock.timers.reset();
    resetFakeMaps();
    setSearch("");
  });
  setSearch("");

  const report = makeReport({
    id: "00000000-0000-4000-8000-000000000009",
    village: VILLAGES[0].id,
  });
  stubFetch(t, {
    "/api/reports": [{ body: { reports: [report] } }],
  });

  const fakeMap = new FakeMap();
  render(
    <MapContext value={fakeMap.asMap()}>
      <VillagePopup staff={false} />
      <button type="button">Outside focus target</button>
    </MapContext>,
  );
  await flush();

  act(() => {
    fireVillageEvent(fakeMap, "click", 0);
  });
  assert.ok(screen.getByRole("dialog", { name: VILLAGES[0].name }));

  const popupLink = screen.getByRole("link", { name: "Show in reports" });
  act(() => {
    popupLink.focus();
  });
  assert.equal(document.activeElement, popupLink);

  const outside = screen.getByRole("button", { name: "Outside focus target" });
  act(() => {
    outside.focus();
  });

  act(() => {
    mock.timers.tick(199);
  });
  assert.ok(screen.getByRole("dialog", { name: VILLAGES[0].name }));

  act(() => {
    mock.timers.tick(1);
  });
  assert.ok(!screen.queryByRole("dialog"), "Popup should close 200 ms after focus leaves");
});

test("10. Leaving and re-entering the same village within 200 ms keeps the popup open", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => {
    cleanup();
    mock.timers.reset();
    resetFakeMaps();
    setSearch("");
  });
  setSearch("");

  const report = makeReport({
    id: "00000000-0000-4000-8000-000000000010",
    village: VILLAGES[0].id,
  });
  stubFetch(t, {
    "/api/reports": [{ body: { reports: [report] } }],
  });

  const fakeMap = new FakeMap();
  render(
    <MapContext value={fakeMap.asMap()}>
      <VillagePopup staff={false} />
    </MapContext>,
  );
  await flush();

  act(() => {
    fireVillageEvent(fakeMap, "mousemove", 0);
  });
  act(() => {
    mock.timers.tick(HOVER_DELAY);
  });
  assert.ok(screen.getByRole("dialog", { name: VILLAGES[0].name }));

  act(() => {
    fakeMap.fire("mouseleave", { point: { x: 10, y: 10 }, type: "mouseleave" }, HIT_LAYER);
  });
  act(() => {
    mock.timers.tick(100);
  });

  act(() => {
    fireVillageEvent(fakeMap, "mousemove", 0);
  });
  act(() => {
    mock.timers.tick(1_000);
    mock.timers.runAll();
  });

  assert.ok(screen.getByRole("dialog", { name: VILLAGES[0].name }));
});

test("11. Keyboard focus inside a popup prevents hovering another village from switching it", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => {
    cleanup();
    mock.timers.reset();
    resetFakeMaps();
    setSearch("");
  });
  setSearch("");

  const report = makeReport({
    id: "00000000-0000-4000-8000-000000000011",
    village: VILLAGES[0].id,
  });
  stubFetch(t, {
    "/api/reports": [{ body: { reports: [report] } }],
  });

  const fakeMap = new FakeMap();
  render(
    <MapContext value={fakeMap.asMap()}>
      <VillagePopup staff={false} />
    </MapContext>,
  );
  await flush();

  act(() => {
    fireVillageEvent(fakeMap, "click", 0);
  });
  assert.ok(screen.getByRole("dialog", { name: VILLAGES[0].name }));

  const popupLink = screen.getByRole("link", { name: "Show in reports" });
  act(() => {
    popupLink.focus();
  });
  assert.equal(document.activeElement, popupLink);

  act(() => {
    fireVillageEvent(fakeMap, "mousemove", 1);
  });
  act(() => {
    mock.timers.tick(HOVER_DELAY + 500);
  });

  assert.ok(screen.getByRole("dialog", { name: VILLAGES[0].name }));
  assert.equal(screen.queryByRole("dialog", { name: VILLAGES[1].name }), null);
});
