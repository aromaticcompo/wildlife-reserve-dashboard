# PR 19: component tests with a DOM

Issue #19. Three reviews (PR #18, PR #21 Codex round 1 item 8, PR #23) left 11 behaviours of the map, the reports panel and the village popup untested, because `npm test` can't render React components today. This PR adds a DOM test setup and tests for all 11. **Test-only: no product code changes.** Decisions the user made on 2026-12-16 (all option A):

0. **Scope:** all 11 behaviours in this PR (one shared setup).
1. **Setup:** stay on `node:test` + `tsx`. Add `jsdom` and `@testing-library/react` (dev only). Component tests are `*.dom.test.tsx`, run by a new `test:dom` script **without** `--conditions=react-server`. Not chosen: Vitest (second runner), Playwright (slow, real tile server).
2. **Fake MapLibre:** `mock.module("maplibre-gl", …)` from `node:test`. Not chosen: an injectable loader prop (product change).
3. **CI:** `npm test` runs both: `test:server` (today's command, renamed) then `test:dom`. CI keeps its single `npm test` step.
4. **A test finds a real bug:** stop and tell the user. Fix in this PR only if small and the user OKs it; otherwise a new issue.

## Spike (2026-12-16, throwaway, deleted)

A copy of main with jsdom 31 and Testing Library 16 rendered the real `SatelliteMap` in `<StrictMode>` with a fake `maplibre-gl`. It passed on **Node 22.24 and Node 24.24**, and failed (2 live maps, expected 1) when the `cancelled` check after `import("maplibre-gl")` was removed. Findings the build must follow:

- `mock.module` needs `--experimental-test-module-mocks` on both Node versions (without it, `mock.module` is not a function). Child test processes inherit the flag.
- Use the **`namedExports`** option. Node 22 ignores the newer `exports` option (the fake was never used), Node 24 only prints a deprecation warning for `namedExports`.
- `mock.module` does catch the component's **dynamic** `import("maplibre-gl")` under tsx.
- The package has no `"type": "module"`, so tsx compiles `.tsx` tests to **CommonJS**: no top-level `await`. Call `mock.module(...)` at the top, then load the component under test inside `before(async () => { ... await import("./SatelliteMap") })`. Static `import type` is fine.
- CSS reaches Node through CommonJS `require`, so the setup needs **both** an ESM `load` hook (via `module.register`) and `Module._extensions[".css"]` / `[".module.css"]` handlers. Plain `.css` → empty module; `.module.css` → a `Proxy` that returns the key as the class name (`__esModule` → `false`).
- `IS_REACT_ACT_ENVIRONMENT = true` on `globalThis`.

## Prompt for the builder

> Build issue #19 for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-19-component-tests.md` as the spec. Create only the files it lists; do not edit any file under `components/`, `lib/`, `app/` or `db/` except creating the three `*.dom.test.tsx` files. No network, no database, no `.env.local`, no sleeps: use `mock.timers` or resolved promises. Make the edits; don't plan or ask; reply DONE.

## Files

| File | Change |
|---|---|
| `package.json`, `package-lock.json` | Claude already added `jsdom` and `@testing-library/react` to `devDependencies`. Scripts: `"test": "npm run test:server && npm run test:dom"`, `"test:server": "tsx --conditions=react-server --test \"**/*.test.ts\""` (today's command), `"test:dom": "tsx --experimental-test-module-mocks --import ./test/dom/setup.mjs --test \"**/*.dom.test.tsx\""`. Claude edits this, not the builder. |
| `test/dom/setup.mjs` (new) | Creates one `JSDOM` (`url: "http://localhost/"`, `pretendToBeVisual: true`) and copies `window`, `document`, `navigator`, `HTMLElement`, `Element`, `Node`, `Event`, `KeyboardEvent`, `FocusEvent`, `MouseEvent`, `MutationObserver`, `getComputedStyle`, `requestAnimationFrame`, `cancelAnimationFrame` onto `globalThis` (bind lower-case functions to the window). Make `window.setTimeout/clearTimeout/setInterval/clearInterval` **call through to `globalThis`'s at call time** (`(...a) => globalThis.setTimeout(...a)`), so `mock.timers` also controls the components' `window.setTimeout`. Stubs jsdom lacks: `ResizeObserver` (no-op class), `window.matchMedia` (returns `matches: false`). Registers `./css-hooks.mjs` and the CommonJS CSS handlers. Sets `IS_REACT_ACT_ENVIRONMENT`. |
| `test/dom/css-hooks.mjs` (new) | The ESM `load` hook described above. |
| `test/dom/fakes.ts` (new) | Shared fakes, imported by tests. **`FakeMap`**: records every instance in an exported array; `remove()` counts calls; `on(type, [layerId,] fn)` / `off(...)` / `fire(type, event, layerId?)`; `addControl`, `touchZoomRotate.disableRotation`, `keyboard.disableRotation`; `getCanvas()` (a real `document.createElement("canvas")`, so `style.cursor` works, with `clientWidth/Height`), `getContainer()` (800×600), `getZoom/getMinZoom/setMinZoom`, `project(lngLat)` (a fixed in-view point per village, e.g. from the village's index), `getSource` (truthy for `"geo-villages"`), `getLayer/addLayer/removeLayer` (a set), `queryRenderedFeatures` (returns what the test set, default `[]`), `jumpTo`. **`navigation`**: a fake `useSearchParams` built on `useSyncExternalStore` that reads `window.location.search` and re-renders when `history.replaceState` is called (wrap it once to notify listeners). **`stubFetch(routes)`**: replaces `globalThis.fetch` with a scripted function (per-URL queue of `{ status, body }`), records calls, and restores on `t.after`. Fixtures use the app's own village data (`data/geo`) and made-up report text; never real OSM place names. |
| `components/map/SatelliteMap.dom.test.tsx` (new) | Behaviours 1–5 below. Mock `maplibre-gl` with `FakeMap` and controls. Set `process.env.NEXT_PUBLIC_MAPTILER_KEY` per test (delete it for behaviour 4). |
| `components/reports/ReportsPanel.dom.test.tsx` (new) | Behaviours 6–7. Mock `next/navigation` with the fake `useSearchParams`. Stub `fetch` for `/api/reports` and `/api/reports/<id>` with `ListData` / `{ report }` bodies built from `lib/types`. Render `<h2 id="reports-heading" tabIndex={-1}>` next to the panel, as the page does. |
| `components/map/layers/VillagePopup.dom.test.tsx` (new) | Behaviours 8–11. Render `<MapContext value={fakeMap}><VillagePopup staff={false} /></MapContext>` (plus `ReportsPanel` for behaviour 8). Mock `next/navigation`; stub `fetch`. Fire map events on `FakeMap` with `{ point, features: [{ properties: { id } }], type }`. Use `mock.timers.enable({ apis: ["setTimeout"] })` for the 500 ms hover delay (`HOVER_DELAY`) and the 200 ms close timer. |

## The 11 behaviours

**A. Map lifecycle** (`components/map/SatelliteMap.tsx`)
1. `<StrictMode>` double mount: exactly one live (not removed) map at the end; any earlier instance removed.
2. Unmount before the `import("maplibre-gl")` promise resolves: no map is created. (Render then unmount in the same tick, then flush promises.)
3. Unmount removes the live map exactly once, and only after a microtask (`remove` count is 0 right after `unmount()`, 1 after `await Promise.resolve()`; still 1 after more flushing).
4. No `NEXT_PUBLIC_MAPTILER_KEY`: "Add NEXT_PUBLIC_MAPTILER_KEY…" shows and no map is created.
5. `error` with `sourceId: "satellite"`, `error.status` 401 or 403 shows the "key was refused" message; any other status shows "unavailable"; a later `sourcedata` with `sourceId: "satellite"`, `tile: { state: "loaded" }` clears "unavailable" but **not** the refused message.

**B. Reports panel** (`components/reports/ReportsPanel.tsx`)
6. Retry: the list fetch fails → "Couldn’t load report data" + Retry; clicking Retry fetches again and the rows show. Same for the detail (`?report=<id>`).
7. Closing the detail ("Back to reports" or Escape) returns focus to the row button that opened it. If that row is gone (the detail was opened from a shared link, or the next poll removed the row), focus goes to "Show filters"; the `reports-heading` fallback is covered only if it can be reached without changing product code.

**C. Village popup** (`components/map/layers/VillagePopup.tsx`)
8. With a report detail open (`?report=<id>`), Escape inside the open popup closes the popup and leaves the detail open.
9. Focus moving from the popup to an element outside it closes the popup (after the 200 ms close timer).
10. Pointer leaves the village (`mouseleave`), then re-enters the same village (`mousemove`) before 200 ms: the popup stays open after the timers run out.
11. While a popup link has keyboard focus, hovering another village for longer than `HOVER_DELAY` does not switch the popup.

Already covered, don't duplicate: `components/reports/polling.test.ts`, `components/map/layers/*.test.ts`, `components/map/map.test.ts`.

## Checks

1. `npm run lint`, `npm run typecheck` (the new `.tsx` and `.ts` test files are inside `tsconfig.json`'s `include`), `npm test` (twice, to catch flaky timer tests), `npm run build`.
2. `npm run test:dom` passes on Node 22 locally and on Node 24 (`npx node@24`), and needs no database, network or `.env.local`.
3. **Each test proven:** for at least one behaviour per group (A, B, C), break it in a temporary copy, see its test fail, restore. Recorded in the PR body.
4. CI green.
5. Codex review (yes/no): all 11 behaviours covered; each test fails when its behaviour breaks; no network or DB; no product code changed; CI runs the new tests through `npm test`; fake timers, not sleeps.
6. README Scripts table (`test`, `test:server`, `test:dom`) and the spec's Later list (#19 done), by Claude.
7. After the merge: production check (`/` 200, `/api/reports` has reports, POST 401 same origin / 403 foreign, `/api/simulate` 404, `simulate` schedule active).
