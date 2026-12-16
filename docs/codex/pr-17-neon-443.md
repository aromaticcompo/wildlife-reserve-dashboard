# PR 17: Neon over port 443 (opt-in WebSocket transport)

Issue #17. On the phone hotspot and on Proton VPN, Postgres port 5432 is blocked, so `db:migrate`, `db:seed`, `staff` and the local dev server's API time out. Vercel and CI are not affected. Decisions the user made on 2026-12-16:

1. **Approach:** keep postgres.js and swap only its transport. postgres.js accepts a `socket` option. Give it a WebSocket stream to Neon's proxy on 443 (`wss://<host>/v2?address=<host>:5432`). Every query, `sql.begin`, `sql.unsafe` and the `ISql` type stay unchanged. Not chosen: switching to `@neondatabase/serverless` (rewrites every query, and CI would need Neon's WebSocket proxy) and fixing only the scripts (the dev server would still fail).
2. **Opt-in:** used only when `DATABASE_TRANSPORT=websocket`, set in `.env.local` by hand. Any other value, or no value, keeps today's TCP path. Production, previews and CI never set it.
3. **Proof:** with Proton VPN on, which blocks 5432. Claude runs it with the user (see Checks).

## Spike (2026-12-16, throwaway, read-only)

`postgres@3.4.11` plus `ws@8` against the production Neon host ran a count, a `sql.begin` and a `sql.unsafe` over 443 only (checked with `ss`). Neon answers the SSL request with `N`, so postgres.js must run with `ssl: false`: the `wss://` layer already encrypts. Two details are needed:
- `socket` must resolve to an **already open** stream. postgres.js starts the Postgres handshake as soon as it gets the socket, so resolve on the WebSocket's `open` event and reject on `error`.
- The stream needs a `readyState` getter (`"open"` while the WebSocket is OPEN, otherwise `"closed"`) and a no-op `setKeepAlive`. Without `readyState`, `sql.end()` hangs forever.

## Prompt for the builder

> Build issue #17 for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-17-neon-443.md` as the spec. Touch only the files it lists. Do not change any query, transaction, test database setup, CI file or the default (TCP) connection options. Never log or print a connection string. Make the edits; don't plan or ask; reply DONE.

## Files

| File | Change |
|---|---|
| `package.json`, `package-lock.json` | Add `ws` (^8) to `dependencies` and `@types/ws` to `devDependencies`. Claude runs the install, not the builder. |
| `db/connect.ts` (new) | No `"server-only"` import: the scripts use it too. Exports `connectOptions(url: string, options: postgres.Options<{}>, env = process.env)`, which returns `options` unchanged unless `env.DATABASE_TRANSPORT === "websocket"`. When the flag is on, it returns `{ ...options, ssl: false, socket: () => openWebSocket(host) }`, with `host` taken from `new URL(url).hostname`. Also exports `openWebSocket(host)`: it loads `ws` with a **dynamic** `import("ws")` (so the TCP path never loads it), opens `wss://${host}/v2?address=${host}:5432`, and on `open` resolves `createWebSocketStream(ws)` with the `readyState` getter and the no-op `setKeepAlive` described above. On `error` it rejects with `new Error("WebSocket connection to the database failed")` plus the error's `code` only (no URL). Also exports `connect(url, options)` = `postgres(url, connectOptions(url, options))`. |
| `db/connect.test.ts` (new) | `node:test`, no network: flag absent gives back the same options object with no `socket` key; flag `"tcp"` or any other value does the same; flag `"websocket"` keeps the given options (e.g. `max: 5`), adds a `socket` function and `ssl: false`; the host comes from the URL (check through a stubbed opener or by asserting on `connectOptions` only, never by connecting). |
| `lib/db.ts` | `postgres(url, { max: 5, idle_timeout: 20 })` becomes `connect(url, { max: 5, idle_timeout: 20 })`. Keep it lazy and keep `"server-only"`. |
| `db/migrate.mts`, `db/seed.mts`, `db/staff.mts` | Same swap: `postgres(url, {...})` becomes `connect(url, {...})` with the same options. |
| `.env.example` | Add a commented block: `# Optional. Set to websocket to reach Neon over port 443 when your network blocks 5432. Local use only.` followed by `# DATABASE_TRANSPORT=websocket`. |
| `README.md` | Claude adds one line under local setup about the flag (not the builder). |
| `docs/superpowers/specs/2026-12-12-wildlife-dashboard-rebuild-design.md` | Claude moves #17 off the Later list and notes it as done (not the builder). |

Not changed: `db/reports.db.test.ts` and `lib/simulate/run.db.test.ts` (CI's plain Postgres must stay on TCP), `.github/workflows/ci.yml`, `next.config.ts` (unless `next dev` fails to bundle `ws`; if so, add `serverExternalPackages: ["ws"]` and say so in the PR).

## Checks

1. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (the build needs no database).
2. CI green.
3. Proof on Proton VPN (the user toggles it; read-only unless the user OKs a write):
   - Flag off: `npm run staff -- list` hangs or times out (the block is real).
   - Flag on: `npm run staff -- list` works, and the dev server's `/api/reports` returns reports. `ss -tnp` during the run shows only 443 to Neon, never 5432.
   - `npm run db:migrate` with the flag on, **only with the user's OK** (the schema is idempotent, but it is still a production write).
   - `db:seed` is not run: it writes rows, and it shares the same helper.
4. Codex review (yes/no): default path unchanged, flag-only, no secrets logged, all four client places use the helper, CI untouched, no production writes except an OK'd migrate.
5. After the merge: production check (`/` 200, `/api/reports` has reports, POST 401 same origin / 403 foreign, `/api/simulate` 404, `simulate` schedule active and the latest report time moves).
