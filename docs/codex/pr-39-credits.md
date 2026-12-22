# PR 39: credits footer (issue #39)

## Goal
Add a small credits strip at the bottom of the dashboard page.

## Change (app/page.tsx only)
After the `<div className="flex flex-1 flex-col md:flex-row">…</div>` block in `Home`, add a `<footer>`:
- Look matches the header: `bg-forest-900`, `border-t-4 border-ochre-600`, `px-5 py-3`, `text-sm`, `text-sand-200`. The word "Credits" in `font-semibold text-ochre-200`; names in `text-panel` (or `font-semibold`).
- Content, as a plain `<p>`. Desktop: one line separated by " · ". Phone: the two people wrap onto separate lines (e.g. each person in a `<span className="block sm:inline">`):
  - **Credits**
  - Abhiram Tapoonidhi: front-end & back-end development, testing
  - Syeda Siddique Hafiza: UI theme design, presentation lead, testing
- Use `<h2 className="sr-only">Credits</h2>` only if it reads better for screen readers; otherwise a visible "Credits" label is enough. Keep it static: no links, icons, client code or new components.
- The footer must sit below both the map and the reports panel and must not shrink the map: the body is already `flex min-h-dvh flex-col` and the middle div is `flex-1`.

## Out of scope
No other files, no README, no new colours or tokens.

## Checks
lint, typecheck, npm test, build, axe 0 (scratch Playwright), desktop + phone screenshots.
