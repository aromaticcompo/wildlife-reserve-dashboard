# PR 3 · Satellite map: reference for Codex

Issue #3. Design: `docs/superpowers/specs/2026-12-12-wildlife-dashboard-rebuild-design.md`.

The files below are a working, tested reference. Codex can use them as they are, or as the spec to build against. Either way, the result must pass every check under **Done when**.

## Prompt for `codex exec`

> Build issue #3 (satellite map) for this Next.js 16 app. Read `AGENTS.md` first. Use `docs/codex/pr-03-satellite-map.md` as the spec and the files it lists as the reference. Touch only those files.
> The base map is satellite imagery only, with no provider labels, roads or borders, because every name on the map must be fictional. No rotation or tilt. No glows, gradients or decorative styling: the map is the focus.
> Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, and fix anything that fails before you finish.

## Files

| File | What it does |
|---|---|
| `components/map/region.ts` | Where the map looks: region bounds (Kabini forest edge), pan limits, zoom range 10.5 to 18. |
| `components/map/style.ts` | MapLibre style: MapTiler `satellite-v2` imagery only, with a dark green background while tiles load. Reads `NEXT_PUBLIC_MAPTILER_KEY`. |
| `components/map/SatelliteMap.tsx` | The map component. Fills its parent and adds zoom buttons, a metric scale and attribution. Shows a plain message when the key is missing or refused. |
| `components/map/context.ts` | `useMap()` for overlay layers. |
| `components/map/index.ts` | Public exports. |
| `components/map/map.test.ts` | Tests for the region, zoom range and the style. They don't depend on any PR 2 file, so this PR stands alone. |
| `app/page.tsx` | Only the map placeholder is swapped for `<SatelliteMap>`. |
| `.env.example` | Adds `NEXT_PUBLIC_MAPTILER_KEY`. |

`components/map/layers/` is **not** part of this PR. It belongs to PRs 4, 6 and 10.

## Contract for later PRs

Overlay layers are client components rendered as children of `<SatelliteMap>`. They call `useMap()`, which returns `null` until the map has loaded and the live MapLibre `Map` after that. They add their own sources and layers, and remove them on unmount.

## Things that went wrong once (don't repeat them)

- MapLibre's stylesheet sets `position: relative` on the map element, which overrides Tailwind's `absolute`. The map collapses to the top of the page and the header covers the zoom buttons. So the map element only gets `h-full w-full`, and a wrapper `div` does the positioning.
- `NEXT_PUBLIC_` variables are baked in when the app is built. After changing the key, restart `npm run dev` or rebuild.

## Done when

1. You have a free MapTiler key (cloud.maptiler.com, under **API keys**). It's in `.env.local` as `NEXT_PUBLIC_MAPTILER_KEY` and in Vercel's environment variables. In the MapTiler dashboard, the key is limited to `localhost` and the Vercel domains.
2. On `npm run dev`, the map fills the main area with real satellite imagery of the Kabini forest edge. You can zoom from the whole region down to one village's rooftops, and it stays sharp. "© MapTiler" shows in the corner.
3. At 375 px wide, the map sits above the reports panel and the page doesn't scroll sideways.
4. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass locally and in CI.
