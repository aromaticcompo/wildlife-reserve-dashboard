# PR 14: Staff sign-in and status buttons

Issue #14, plus the status-change scope moved from #5. The user chose the sign-in method on the issue on 2026-12-15: option B, our own authenticator code, not Clerk.

## Scope

Ships: staff sign-in with a name and a 6-digit authenticator (TOTP) code; a signed session cookie; sign-out; a protected `PATCH /api/reports/:id/status`; status buttons in the report detail panel, shown only to staff; a script to add and remove staff. Visitors see everything and change nothing.

Out: logging new reports (#7), report pins (#6), notes on status changes, `proxy.ts` (the server check on each write route is the protection), QR codes (the script prints the setup key and link instead), and any outside auth service.

## Prompt for `codex exec`

> Build issue #14 (staff sign-in with an authenticator code, and status buttons) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-14-staff-sign-in.md` as the spec. Read the Next.js docs in `node_modules/next/dist/docs/` for Server Actions, `cookies()` and Route Handlers before using them. Touch only the files it lists. Run `npm run lint`, `npm run typecheck` and `npm run build`, and fix anything that fails before you finish (`npm test` may not run in your sandbox; still write the tests). Never print or read `.env.local`.

## Files

| File | What it does |
|---|---|
| `db/schema.sql` | Add the `staff` and `sign_in_attempts` tables (below). Add only; keep it idempotent. |
| `lib/totp.ts` (new) | Pure TOTP: base32 encode/decode, `totp(secret, step)`, `checkCode(secret, code, now)` returning the matching step or null, `newSecret()`, `otpauthUrl(name, secret)`. Node `crypto` only. |
| `lib/session.ts` (new) | Pure session cookie: `signSession(staff, secret, now)`, `readSession(value, secret, now)` returning `StaffRef` or null. Node `crypto` only. |
| `lib/auth.ts` (new) | `import "server-only"`. Cookie name and options, `SESSION_SECRET` check, `currentStaff()` (cookie only, for rendering), `requireStaff(request)` (cookie and database, for writes), `sameOrigin(request)`. |
| `db/staff.ts` (new) | `import "server-only"`. Staff and attempt queries (below). |
| `db/reports.ts` | Add `setReportStatus(id, status, staff)`. Do not change existing functions. |
| `app/sign-in/page.tsx` (new) | Sign-in page. |
| `app/sign-in/SignInForm.tsx` (new) | Client form using `useActionState`. |
| `app/sign-in/actions.ts` (new) | `"use server"`: `signIn`, `signOut`. |
| `app/api/reports/[id]/status/route.ts` (new) | `PATCH` status change. |
| `app/api/reports/[id]/status/route.test.ts` (new) | Route tests that need no database. |
| `lib/totp.test.ts`, `lib/session.test.ts` (new) | Unit tests. |
| `components/reports/StatusButtons.tsx` (new) | The buttons. |
| `components/reports/ReportsPanel.tsx` | Accept a `staff: StaffRef \| null` prop, pass it to `Detail`, render `<StatusButtons>` at the `Issue #14` comment. No other changes. |
| `app/page.tsx` | Read `currentStaff()`, pass it to `ReportsPanel`, add the header sign-in link or the signed-in name and sign-out button. |
| `db/staff.mts` (new) | Script: `add "Name"`, `remove "Name"`, `list`. |
| `package.json` | Add `"staff": "tsx --network-family-autoselection-attempt-timeout=3000 --env-file-if-exists=.env.local db/staff.mts"`. No new dependencies. |
| `.env.example`, `README.md` | Document `SESSION_SECRET` and the staff script. |

Do not edit `lib/types.ts` (use the existing `StaffRef`), other files in `components/`, `data/` or the existing API routes.

## Database

```sql
create table if not exists staff (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  totp_secret text not null,          -- base32, 20 random bytes
  last_step  bigint,                  -- last TOTP step used; stops a code being used twice
  created_at timestamptz not null default now()
);
create unique index if not exists staff_name_key on staff (lower(name));

create table if not exists sign_in_attempts (
  id       bigserial primary key,
  name_key text not null,             -- lower(trim(name)) as typed, even if no such staff
  ip       text not null,
  ok       boolean not null,
  at       timestamptz not null default now()
);
create index if not exists sign_in_attempts_name_idx on sign_in_attempts (name_key, at);
create index if not exists sign_in_attempts_ip_idx on sign_in_attempts (ip, at);
```

`db/staff.ts`:
- `findStaffByName(name)`: case-insensitive, trimmed. Returns `{ id, name, totpSecret, lastStep }` or null.
- `getStaff(id)`: `StaffRef` or null. Rejects non-UUID ids without querying.
- `claimStep(id, step)`: `update staff set last_step = $step where id = $id and (last_step is null or last_step < $step) returning id`. True if a row was updated. This makes the replay check atomic.
- `recentFailures(nameKey, ip)`: failed attempts in the last 15 minutes for that name, and for that IP.
- `recordAttempt(nameKey, ip, ok)`: insert the attempt, and delete rows older than 1 day.

`setReportStatus(id, status, staff)` in one transaction (`sql.begin`): lock the report row (`for update`). Return `"not_found"` if it doesn't exist, or `"unchanged"` if it already has that status. Otherwise update `status` and `updated_at = now()`, insert a `report_events` row with `by_id = staff.id`, `by_name = staff.name`, `note = null`, and return the updated `ReportWithEvents` (reuse `getReport` after the commit).

## Codes (`lib/totp.ts`)

- RFC 6238 with SHA-1, 30-second steps and 6 digits, which is what authenticator apps use by default.
- `checkCode` accepts the current step and one step either side. The code must be exactly 6 digits after removing spaces. Compare with `crypto.timingSafeEqual` on equal-length buffers.
- `otpauthUrl(name, secret)` = `otpauth://totp/Wildlife%20reserve:<encoded name>?secret=<base32>&issuer=Wildlife%20reserve&algorithm=SHA1&digits=6&period=30`.

## Session (`lib/session.ts`, `lib/auth.ts`)

- The cookie value is `base64url(JSON {id, name, exp}) + "." + base64url(HMAC-SHA256)`, signed with `SESSION_SECRET`. Verify the signature with `timingSafeEqual` before parsing. Reject it if expired, malformed or tampered with.
- Lasts 12 hours. Cookie `staff_session`: `httpOnly`, `sameSite: "lax"`, `secure` when `NODE_ENV === "production"`, `path: "/"`, `maxAge` 12 h.
- `SESSION_SECRET` must be at least 32 characters. If it is missing or short, throw when it is first used, not at import or build time. `currentStaff()` returns null instead of throwing, so the public page still renders without it.
- `currentStaff()`: reads the cookie with `cookies()` from `next/headers` and only checks the signature. This is for showing or hiding UI.
- `requireStaff(request: NextRequest)`: reads `request.cookies`, verifies it, then calls `getStaff(id)` so a removed staff member loses access straight away. Uses the database name. Returns `StaffRef` or null.
- `sameOrigin(request)`: true only when the `Origin` header is present and equals `request.nextUrl.origin`.

## Sign in and out (`app/sign-in/`)

- The page shows the heading "Staff sign-in" and the line "Visitors can view everything without signing in." It has a form with Name (`autocomplete="username"`) and Code (`inputmode="numeric"`, `autocomplete="one-time-code"`, `maxlength` 7), a "Sign in" button and a "Back to the dashboard" link. If already signed in, redirect to `/`.
- `signIn(prev, formData)`:
  1. Trim the name. Get the IP from the first `x-forwarded-for` value (`headers()`), or `"unknown"`.
  2. If the name has 5 or more failures in 15 minutes, or the IP has 20 or more, return "Too many tries. Wait 15 minutes and try again." Do not check the code.
  3. Find the staff member. If none, still run a `checkCode` against a fixed dummy secret, so the timing doesn't show whether a name exists.
  4. On a valid code and `claimStep`, record an attempt with ok=true, set the cookie and `redirect("/")`.
  5. Otherwise record ok=false and return "That name and code don't match. Check the code in your authenticator app and try again." Use the same message for an unknown name, a wrong code and a reused code.
- `signOut()`: delete the cookie and `redirect("/")`.
- Server Actions already check Origin; don't add another check there.

## Status route

`PATCH /api/reports/:id/status`, body `{ "status": "<Status>" }`. Every response has `Cache-Control: no-store`. Check in this order:
1. `sameOrigin` fails: `403 { error: "Request blocked." }`.
2. `requireStaff` returns null: `401 { error: "Sign in to change reports." }`.
3. The id is not a UUID: `404 { error: "Report not found." }`.
4. `Content-Type` is not JSON, the body is invalid, or the status is not in `STATUSES`: `400 { error }`.
5. `setReportStatus`: `not_found` gives 404. `unchanged` gives `409 { error: "The report already has that status." }`. Success gives `200 { report }`.

Steps 1 to 4 must run without a database, so the tests can cover them. A request with no cookie must return 401 before any query runs.

## Buttons (`StatusButtons.tsx`)

- Shown only when `staff` is not null. Put them in a `role="group"` with `aria-label="Change status"`, and show one button for each status other than the current one, in workflow order:
  - new: "Reopen"
  - acknowledged: "Acknowledge"
  - responding: "Start responding"
  - resolved: "Resolve"
- On click, disable all the buttons, send the PATCH with `(i, o) => fetch(i, o)`, then call the detail's `retry()` so the timeline shows the new event with the staff name.
- Errors show inline with `role="alert"`:
  - 401: "Your sign-in has ended. Sign in again." with a link to `/sign-in`.
  - 409: refresh only.
  - Other errors: "The status could not be changed. Try again."
- Plain buttons in the panel's style, at least 44 px tall on phones, with visible focus rings.

## Header (`app/page.tsx`)

On the right of the existing header:
- Visitors see a "Staff sign-in" link.
- Staff see "Signed in as <name>" and a "Sign out" button, in a form that posts the `signOut` action.

Keep the header one line at 375 px: the name truncates with ellipsis.

## Staff script (`db/staff.mts`)

- `npm run staff -- add "Asha"`: rejects a name that's empty, over 60 characters or already used. Creates the secret, inserts the row, and prints the name, the setup key in groups of 4 and the `otpauth://` link, with the line "Add this key in the staff member's authenticator app, then delete this output."
- `npm run staff -- remove "Asha"` and `npm run staff -- list` (names and created dates, never secrets).
- Refuses `add` when there are already 5 staff.

## Look

Plain operations UI that matches the panel. Use the tokens from `styles/tokens.css`: `bg-panel`, `border-border`, `text-text`, `text-muted` and forest greens. No gradients, pills, emoji, middle dots or uppercase tracked labels. The sign-in page is a single column, at most 360 px wide, with labels above the inputs.

## Tests

- `lib/totp.test.ts`:
  - RFC 6238 SHA-1 vectors, truncated to 6 digits, with secret `12345678901234567890` at times 59, 1111111109, 1111111111, 1234567890 and 2000000000.
  - base32 round-trip.
  - The ±1 step window is accepted; ±2 steps is rejected.
  - Malformed codes are rejected ("12345", "abcdef", "1234567").
- `lib/session.test.ts`: round-trip; tampered payload; tampered signature; expired; wrong secret; garbage values.
- `app/api/reports/[id]/status/route.test.ts`, with `SESSION_SECRET` set in the test:
  - Missing or foreign Origin gives 403.
  - No cookie gives 401.
  - A tampered cookie gives 401.
  - Every 403 and 401 has `no-store` and a JSON `error`.

## Done when

1. Visitors see no buttons, and a direct PATCH returns 401, or 403 from another origin.
2. Staff added by the script can sign in. A status change appears in the timeline with their name, and sign-out works.
3. A wrong code, a reused code and a sixth try in 15 minutes are all refused.
4. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass.
