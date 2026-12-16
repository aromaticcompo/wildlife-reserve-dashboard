# PR 37: share one /api/reports poll

Issue #37. Five components call `useReports("/api/reports", true)` (ReportsPanel list, ReportPins, VillagePopup, AlertZones, FlashBanner), so each tab sends 5 identical requests every 10 s, each a Neon query for up to 500 rows. This PR makes them share one poll per URL. Decisions the user made on 2026-12-16 (all option A):

1. **Where:** a small store keyed by URL inside `useReports`. The five callers don't change. Not chosen: a context provider in `app/page.tsx`.
2. **Retry:** any component's Retry restarts the one shared poll for everyone.
3. **Proof:** tests that count fetches, plus one real-page count of `/api/reports` requests.

## Design

- **New `components/reports/pollStore.ts`** (no React; plain TS so `node:test` covers it in `test:server`):
  - `createPollStore(deps)` returns `{ subscribe(url, poll, listener) => unsubscribe, get(url, poll), retry(url, poll) }`. `deps` is the same `Dependencies` object `startPolling` takes.
  - One entry per key `${poll ? "poll" : "once"} ${url}`: `{ state, listeners, stop }`. `state` is an immutable object `{ data?, now?, failure?: { status?: number } }`, replaced (never mutated) on each change, so `useSyncExternalStore` sees a stable snapshot.
  - First subscriber creates the entry and calls the **existing, unchanged** `startPolling(url, poll, deps, onSuccess, onFailure)`. Success sets `{ data, now: Date.now() }` and clears `failure`; failure sets `failure` and **keeps** the last `data` (today's behaviour).
  - A late subscriber gets the current `state` at once: no new fetch, no "Loading" flash.
  - Last unsubscribe stops the poll and deletes the entry **after a microtask** (`queueMicrotask`), and only if nobody re-subscribed in between. This keeps React StrictMode's unmount/remount in dev from starting a second poll. A fresh subscribe after the entry is gone starts a new poll (fresh fetch).
  - `retry(url, poll)`: clear `failure`, notify, stop the current `startPolling` and start a new one (immediate load). All subscribers see the result.
- **`components/reports/useReports.ts`**: same signature and return shape (`snapshot`, `failed`, `notFound`, `retry`). Build the browser `deps` exactly as today (keep the wrapped `fetch: (input, init) => fetch(input, init)`; a bare `window.fetch` throws "Illegal invocation"). Create **one module-level store lazily** on first use in the browser (not at import: the module is also imported during server rendering). Read with `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)`; the server snapshot is the empty state. `snapshot` keeps its `{ url, data, now }` shape; `failed` / `notFound` come from `state.failure`.
- The report detail (`/api/reports/<id>`, `poll = false`) goes through the same store (key `once …`); fine, nothing else shares it.
- `components/reports/polling.ts` does **not** change.

## Prompt for the builder

> Build issue #37 in this Next.js 16 app. Read `AGENTS.md`, then `docs/codex/pr-37-shared-poll.md` as the spec. Use ONLY file read and file write tools; run no commands (they are blocked and abort the run). Create or edit only the files in the Files table. No network, no database, no `.env.local`, no sleeps in tests (`mock.timers` or flushed promises). Make the edits; don't plan or ask; reply DONE with the list of files written.

## Files

| File | Change |
|---|---|
| `components/reports/pollStore.ts` (new) | The store above. |
| `components/reports/useReports.ts` | Read from the shared store as above. |
| `components/reports/pollStore.test.ts` (new) | `node:test` with fake `deps` (scripted fetch, fake `setInterval`/`clearInterval` you tick by hand, `isHidden`, `subscribe`). Cases: (a) 3 subscribers, same URL → 1 fetch at start and 1 per tick, all get the **same** `state` object; (b) different URL → its own poll; (c) late subscriber gets current data with no extra fetch; (d) failure reaches all and keeps old data; success clears it; (e) `retry` → exactly one new fetch, everyone updated; (f) last unsubscribe → after a microtask the interval is cleared and the visibility listener removed; (g) unsubscribe + re-subscribe in the same tick (StrictMode) → still one poll, no second fetch; (h) subscribe after the entry is gone → fresh fetch. |
| `components/reports/sharedPoll.dom.test.tsx` (new) | Render the real `ReportsPanel` and `VillagePopup` together (inside `MapContext` with `FakeMap`, `next/navigation` mocked as in the #19 tests), `stubFetch` for `/api/reports`, `mock.timers` for `setInterval`: 1 `/api/reports` call after mount, 2 after one 10 s tick (not 2 and 4). Also in `<StrictMode>`: still 1 call after mount. |
| Existing `*.dom.test.tsx` | Only if the store's module-level state leaks between tests: unmount (`cleanup()`) then flush a microtask so entries are deleted. Do not weaken any assertion. |

## Checks

1. `npm run lint`, `npm run typecheck`, `npm test` (twice), `npm run test:dom` ×10, Node 24, `npm run build`.
2. **New tests proven:** break the sharing (key the store per subscriber), break teardown (never stop on last unsubscribe), break retry (clear only the error, don't restart); each must fail its test. Add these to a `mutants.sh` in `~/handoffs/pr37-tools/` (same pattern as `~/handoffs/pr19-tools/mutants.sh`) and keep all #19 mutations passing.
3. **Real page:** `npm run build && npm run start` locally (reads the reports from Neon, GET only, no writes), headless Chromium counts `/api/reports` requests over 35 s with the page open: expect 4 (1 + 3 ticks), not 20. Then the user opens the PR's preview link, DevTools → Network → filter `api/reports`, and sees one request every 10 s.
4. CI green. Codex review (yes/no): one fetch per URL per tick whatever the number of subscribers; teardown leaks no timer or listener; StrictMode-safe; Retry restarts for all; no change to `polling.ts` behaviour; `useReports` return shape unchanged; no network/DB in tests.
5. After the merge: production check (`/` 200, `/api/reports` has reports, POST 401 same origin / 403 foreign, `/api/simulate` 404, `simulate` schedule active).
