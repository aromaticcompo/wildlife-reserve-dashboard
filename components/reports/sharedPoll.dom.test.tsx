import assert from "node:assert/strict";
import { before, mock, test } from "node:test";
import { StrictMode } from "react";
import { act, cleanup, render } from "@testing-library/react";
import { FakeMap, flush, navigation, resetFakeMaps, setSearch, stubFetch } from "@/test/dom/fakes";
import { MapContext } from "../map/context";

mock.module("next/navigation", { namedExports: navigation });

let VillagePopup: typeof import("../map/layers/VillagePopup").VillagePopup;
let ReportsPanel: typeof import("./ReportsPanel").ReportsPanel;

before(async () => {
  ({ VillagePopup } = await import("../map/layers/VillagePopup"));
  ({ ReportsPanel } = await import("./ReportsPanel"));
});

for (const strict of [false, true]) {
  test(`ReportsPanel and VillagePopup share one poll${strict ? " in StrictMode" : ""}`, async t => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    t.after(async () => {
      cleanup();
      await Promise.resolve();
      resetFakeMaps();
      setSearch("");
    });
    setSearch("");
    const url = "/api/reports";
    const { calls } = stubFetch(t, { [url]: [{ body: { reports: [] } }] });
    const count = () => calls.filter(call => call.url === url).length;
    const children = (
      <MapContext value={new FakeMap().asMap()}>
        <ReportsPanel staff={null} />
        <VillagePopup staff={false} />
      </MapContext>
    );
    render(strict ? <StrictMode>{children}</StrictMode> : children);
    await flush();
    assert.equal(count(), 1);
    act(() => t.mock.timers.tick(10000));
    await flush();
    assert.equal(count(), 2);
  });
}
