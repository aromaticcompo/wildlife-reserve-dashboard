import assert from "node:assert/strict";
import { test, mock, before, after, type TestContext } from "node:test";
import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { fakeMaps, flush, maplibreExports, resetFakeMaps } from "@/test/dom/fakes";

mock.module("maplibre-gl", { namedExports: maplibreExports });

let SatelliteMap: typeof import("./SatelliteMap").default;

before(async () => {
  ({ default: SatelliteMap } = await import("./SatelliteMap"));
});

after(() => {
  cleanup();
});

function setupTestEnv(t: TestContext, key: string | null = "test-maptiler-key") {
  resetFakeMaps();
  const previous = process.env.NEXT_PUBLIC_MAPTILER_KEY;
  if (key === null) {
    delete process.env.NEXT_PUBLIC_MAPTILER_KEY;
  } else {
    process.env.NEXT_PUBLIC_MAPTILER_KEY = key;
  }
  t.after(() => {
    cleanup();
    resetFakeMaps();
    if (previous === undefined) {
      delete process.env.NEXT_PUBLIC_MAPTILER_KEY;
    } else {
      process.env.NEXT_PUBLIC_MAPTILER_KEY = previous;
    }
  });
}

test("1. StrictMode double mount leaves one live map and removes any earlier instance", async (t) => {
  setupTestEnv(t);
  render(
    <StrictMode>
      <SatelliteMap />
    </StrictMode>,
  );
  await flush();

  const live = fakeMaps.filter((instance) => instance.removeCalls === 0);
  assert.equal(live.length, 1);
  for (const instance of fakeMaps) {
    if (instance !== live[0]) {
      assert.equal(instance.removeCalls, 1);
    }
  }
});

test("2. Unmount before maplibre-gl resolves creates no map", async (t) => {
  setupTestEnv(t);
  const view = render(<SatelliteMap />);
  view.unmount();
  await flush();

  assert.equal(fakeMaps.length, 0);
});

test("3. Unmount removes the live map once after a microtask", async (t) => {
  setupTestEnv(t);
  const view = render(<SatelliteMap />);
  await flush();

  assert.equal(fakeMaps.length, 1);
  const liveMap = fakeMaps[0];
  view.unmount();

  assert.equal(liveMap.removeCalls, 0);
  await Promise.resolve();
  assert.equal(liveMap.removeCalls, 1);
  await flush();
  assert.equal(liveMap.removeCalls, 1);
});

test("4. Missing NEXT_PUBLIC_MAPTILER_KEY shows guidance and creates no map", async (t) => {
  setupTestEnv(t, null);
  render(<SatelliteMap />);
  await flush();

  assert.match(
    screen.getByRole("status").textContent ?? "",
    /Add NEXT_PUBLIC_MAPTILER_KEY/,
  );
  assert.equal(fakeMaps.length, 0);
});

test("5. Satellite source errors distinguish refused keys from temporary unavailability", async (t) => {
  setupTestEnv(t);

  const status = () => screen.getByRole("status").textContent ?? "";
  for (const code of [503, 404]) {
    render(<SatelliteMap />);
    await flush();
    const firstMap = fakeMaps[0];
    act(() => {
      firstMap.fire("load");
      firstMap.fire("error", { sourceId: "roads", error: { status: 401 } });
    });
    assert.equal(status(), "");

    act(() => {
      firstMap.fire("error", { sourceId: "satellite", error: { status: code } });
    });
    const warning = status();
    assert.match(warning, /unavailable/i);

    for (const event of [
      { sourceId: "roads", tile: { state: "loaded" } },
      { sourceId: "satellite", sourceDataType: "metadata" },
      { sourceId: "satellite", tile: { state: "loading" } },
    ]) {
      act(() => {
        firstMap.fire("sourcedata", event);
      });
      assert.equal(status(), warning);
    }

    act(() => {
      firstMap.fire("sourcedata", { sourceId: "satellite", tile: { state: "loaded" } });
    });
    assert.equal(status(), "");

    cleanup();
    await flush();
    resetFakeMaps();
  }

  render(<SatelliteMap />);
  await flush();
  const secondMap = fakeMaps[0];
  act(() => {
    secondMap.fire("load");
    secondMap.fire("error", { sourceId: "satellite", error: { status: 401 } });
  });
  assert.match(screen.getByRole("status").textContent ?? "", /key was refused/i);

  act(() => {
    secondMap.fire("sourcedata", { sourceId: "satellite", tile: { state: "loaded" } });
  });
  assert.match(screen.getByRole("status").textContent ?? "", /key was refused/i);

  cleanup();
  await flush();
  resetFakeMaps();

  render(<SatelliteMap />);
  await flush();
  const thirdMap = fakeMaps[0];
  act(() => {
    thirdMap.fire("load");
    thirdMap.fire("error", { sourceId: "satellite", error: { status: 403 } });
  });
  assert.match(screen.getByRole("status").textContent ?? "", /key was refused/i);

  act(() => {
    thirdMap.fire("sourcedata", { sourceId: "satellite", tile: { state: "loaded" } });
  });
  assert.match(screen.getByRole("status").textContent ?? "", /key was refused/i);
});
