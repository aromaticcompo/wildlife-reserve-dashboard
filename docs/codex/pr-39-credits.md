# PR 39: credits menu (issue #39)

User changed the plan: NO footer. Credits open from a three-line (hamburger) button in the header.

## Decisions (user)
- Button: far right of the header, after the StaffMenu (Staff sign-in / Signed in as … Sign out).
- Opens a drop-down card below the button, styled like the map key card:
  `border border-rule border-t-4 border-t-forest-900 bg-panel text-text` (see components/map/layers/ReportPins.tsx ~line 225).
- Close on: button click again, Esc (focus returns to the button), click/tap outside.

## Build
1. New client component `components/credits/CreditsMenu.tsx` ("use client").
   - `<button type="button" aria-expanded={open} aria-controls="credits-card">` with an inline SVG of three lines (aria-hidden), `aria-label="Credits"`, colour `text-ochre-200`, touch target at least 44x44 (`size-11` grid place-items-center), visible focus ring that matches the existing header focus style (check app/globals.css for the header focus/ochre-200 ring used on the Sign-in link).
   - Wrapper `relative`; card `id="credits-card"` `absolute right-0 top-full mt-2 z-50 w-72 max-w-[calc(100vw-2.5rem)] whitespace-normal text-left text-sm p-4 shadow`. Render it only when open (or `hidden`).
   - Content:
     - `<h2 className="font-semibold text-forest-900">Credits</h2>` (heading font like the Key heading)
     - List (`<ul>`), each person:
       - **Abhiram Tapoonidhi** — Front-end & back-end development, testing — links: GitHub https://github.com/aromaticcompo (LinkedIn to be added later: leave a clearly named constant `ABHIRAM_LINKEDIN = ""` and only render the LinkedIn link when it is non-empty)
       - **Syeda Siddiqa E Hafiza** — UI theme design, presentation lead, testing (no links yet; same pattern: `HAFIZA_LINKEDIN = ""`)
     - Links: `target="_blank" rel="noopener noreferrer"`, underlined, `text-forest-800 font-semibold`, accessible name like "Abhiram Tapoonidhi on GitHub" (visible text can be "GitHub").
   - Esc: keydown listener on document while open; closes and focuses the button.
   - Outside click: pointerdown on document while open; ignore events inside the wrapper.
   - No animation (keeps prefers-reduced-motion trivially satisfied).
2. `app/page.tsx`: put StaffMenu and CreditsMenu together on the right in a `flex items-center gap-3` wrapper, so the header's justify-between still works. Header has `whitespace-nowrap`: the card must reset it (whitespace-normal). On phones (375 px) the header must still fit: title, sign-in link, button.
3. Tests: add `components/credits/CreditsMenu.dom.test.tsx` using the existing DOM test setup (see other *.dom.test.tsx files and test/dom/setup.mjs; node:test + jsdom + @testing-library style already used there). Cover: closed by default with aria-expanded=false; click opens card + aria-expanded=true and shows both names and the GitHub link with the right href/target/rel; Esc closes and focus returns to the button; pointerdown outside closes; pointerdown inside does not close; LinkedIn link not rendered while the constant is empty.

## Out of scope
No footer, no README, no new colour tokens, no other files.
