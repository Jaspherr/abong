# Web architecture

`frontend/web` is a Vite + React 19 + TypeScript (strict) single-page app styled with Tailwind CSS v4 and shadcn/ui (Radix).

## Folder structure

```text
src/
  app/
    layouts/      Root, public, landing, account (renter and landlord), admin, auth layouts
    providers/    Query client, auth, tooltips, toasts
    router/       Route table (lazy, one chunk per page) and the route error boundary
  components/
    ui/           shadcn primitives, adapted to the design tokens
    common/       Brand-level building blocks: Logo, Photo, StatusBadge, PageHeader…
    layout/       Site header/footer, user menu
    maps/         Provider-agnostic MapView + provider adapters
    forms/        FormField (+ context), ImageUpload
    feedback/     Empty/error states, skeletons
    charts/       Small SVG charts for admin
  features/       Domain logic and composite UI, grouped by domain:
                  auth, landing, discovery, listings, favorites, inquiries, viewings,
                  landlord, verification, admin
  pages/          Route components only — compose features, no business logic
  services/       Data access boundary (currently backed by mock/)
  data/           Seed data for the mock services. Imported only by services/mock
  types/          Domain model
  constants/      Labels, status → tone maps, routes, brand
  hooks/          Generic hooks (document title, media query, debounce, form state)
  lib/            Pure helpers: formatting (₱, dates, distance), geo, query keys
```

**Rule of thumb:** `pages → features → components/services`. Pages never import `data/`. Features never import `services/mock/`.

## Routing

`src/app/router/routes.tsx` uses React Router's data router. Every page module exports `Component` and is lazy-loaded.

| Area | Paths | Guard |
|---|---|---|
| Public | `/`, `/search`, `/listing/:id`, `/landlord/:id`, `/near/:slug`, `/for-landlords`, `/safety`, `/terms`, `/privacy` | none |
| Renter | `/favorites` (guests allowed, device-local), `/inquiries`, `/viewings`, `/overview`, `/profile` | `RequireRole role="renter"` |
| Auth | `/login`, `/register`, `/forgot-password` | none |
| Landlord | `/landlord/dashboard`, `/landlord/properties[/new|/:id]`, `/landlord/inquiries`, `/landlord/viewings`, `/landlord/renters`, `/landlord/reviews`, `/landlord/verification`, `/landlord/profile` | `RequireRole role="landlord"` |
| Admin | `/admin`, `/admin/users`, `/admin/landlords`, `/admin/listings`, `/admin/verifications`, `/admin/reports`, `/admin/analytics`, `/admin/profile` | `RequireRole role="admin"` |

`/landlord/listings` redirects to `/landlord/properties`, which now shows both.

Guests hitting a guarded route are redirected to `/login?next=…`. Signed-in users with the wrong role see an explanation, plus a demo role switch when `DEMO_MODE` is on.

## Data flow

```text
page → feature hook (TanStack Query) → services/*.service.ts → services/mock/db (+ data/)
```

- **Services** are async and return plain domain objects (cloned, so callers can't mutate the store). They simulate latency so loading states are exercised.
- **Query keys** are centralised in `lib/query.ts` (`qk`). Mutations invalidate by domain prefix (`["listings"]`, `["properties"]`, `["admin"]`…).
- **Search state** lives in the URL (`features/discovery/search-params.ts`), so results are shareable and survive refresh.
- **Demo data over time** is saved in `localStorage` (`services/mock/db.ts`). After a week away, `services/mock/demo-dates.ts` moves every saved date forward together, so the demo doesn't look abandoned. Raise the version in `STORAGE_KEYS.demoDb` when seed data changes in a way returning visitors must see; this resets their saved changes.
- **Storage keys** all live in `services/storage-keys.ts`. The app was called Abong until December 2026, so that file also moves anything saved under `abong:` to `kasya:`. Take keys from there, so the move has always run before a store reads them.
- **Scroll position** (`app/layouts/scroll-positions.ts`) is saved per history entry, so only Back and Forward restore it. Coming back from another site opens the page again while it's still short, so it's put back each time the page grows, until it's all there or someone scrolls. Pass `preventScrollReset: true` when changing the URL for something on the same page.
- **My campus or workplace** (`services/my-place.service.ts`) is one saved place that every distance is measured from, unless the search is around somewhere else. It stays on the device. Read it with `useMyPlace()`.
- **What a renter is looking with** (`services/renter-needs.service.ts`) is their rent, move-in cash and number of people. It also stays on the device. `lib/fit.ts` compares it with each listing and gives the reasons a place fits or doesn't, in words. The landing page is the only one that uses it so far.
- **Recently viewed and private notes** (`services/recently-viewed.service.ts`, `services/listing-notes.service.ts`) also stay on the device, through `services/device-store.ts`. Read them with the hooks in `features/listings/use-device-lists.ts`.
- **Auth** is a mock provider (`features/auth`). The session is a user id in `localStorage`.

See [backend-integration.md](backend-integration.md) for swapping the mock layer.

## Maps

`components/maps/map-view.tsx` talks only to the `MapAdapter` interface in `components/maps/types.ts`. The current adapter (`providers/leaflet-osm.ts`) uses Leaflet with OpenStreetMap tiles and is code-split, so Leaflet loads only when a map is on screen. To add Mapbox or Google Maps, implement `MapAdapter` in a new provider file, register it in `PROVIDERS`, and set `VITE_MAP_PROVIDER`.

Maps stay within Pangasinan (`PANGASINAN_BOUNDS`, `MIN_ZOOM`). A map inside a scrolling page takes `yieldsToPage`, which leaves the wheel and one-finger swipes to the page until the map is clicked or focused. A marker with `areaRadiusM` is drawn as a circle instead of a pin.

Prices that would cover each other are drawn as one marker, "5 from ₱2,500", which zooms in when clicked (`components/maps/group-markers.ts`). Labels also move clear of the school or workplace being searched around, so a marker can sit slightly off its point.

`walks` are dotted paths from a school or workplace to the places within a 1.5 km walk, with a mark every five minutes (`lib/walk.ts`, `features/listings/walks.ts`). They're straight-line estimates, never routes, and each map says so. Their minutes are the ones in the listing's distance line, so a mark can't disagree with the words. A path to a hidden address stops at the edge of its circle. Marks shrink and then go as the map zooms out, and `onWalksDrawn` reports how many paths can be seen.

> The public OSM tile server is fine for development but not for production traffic. Use a hosted tile provider before launch.

### Street plans on the landing page

"Walk to class" draws the real streets around a school from `public/streets/<town>.json`, one file for each of ten towns, read by `services/streets.service.ts`. They hold OpenStreetMap roads, buildings and water in metres from the town's centre, so the OpenStreetMap credit is always shown with them. A file loads only when that section is near. Water has to be a closed outline, or filling it floods the streets beside it.

A school outside those towns, or with no road within 200 m in the file, gets a message and a button for the map. No map tile is asked for until someone presses **Map**.

### The 3D scene on the landing page

`features/landing/scene/` is plain TypeScript with three.js and no React. `use-hero-keys.ts` is the only way in: it asks for the graphics card after the page has been painted, loads the scene only if there is one, tells it when the answers change, and stops it when the page is left. Stopping it frees every model, texture, listener and the graphics context.

The sections and the scene meet on a board (`scene-board.ts`). A section puts its canvas there with the facts to draw (`useSpot("house", …)`), and the scene draws whatever is on the board. Neither imports the other.

| File | Holds |
|---|---|
| `surface.ts` | Asks for the graphics card. It has no three.js in it, so a browser that says no never downloads the scene |
| `landing-scene.ts` | Puts it all together: builds the hero first and the rest in the background, in small steps so the page never freezes, and says what happens in each frame |
| `stage.ts`, `picture.ts` | The one renderer, the light, the loop, and drawing into a canvas on the page. The loop stops when nothing moves, after 20 quiet seconds, and while the tab is hidden |
| `materials.ts`, `renter-key.ts`, `keyring.ts` | The metals, the key the answers cut, and the other pieces on the ring |
| `cutter.ts`, `swing.ts` | How the teeth move and how the pieces swing |
| `layer.ts`, `outlines.ts` | What is drawn where, and the shape of each piece for the hand |
| `carry.ts`, `hand.ts` | Carrying the keys, and the mouse and touch events |
| `hero-keys.ts` | The keys in the hero: where they lie, how they fly in, and when they can be held |
| `travelling-key.ts` | The renter's key between its stops |
| `best-fit-lock.ts`, `cash-key.ts` | Two of those stops: the lock on the first card and the cash line |
| `kinds-row.ts`, `small-buildings.ts` | The nine kinds of home |
| `inside-view.ts`, `house-model.ts` | The best fit, cut open and built from its list of rooms |
| `streets-view.ts`, `town-model.ts` | The streets around a school, and where the flags on them go |
| `landlord-ring.ts`, `landlord-keys.ts`, `rent-tag.ts` | The landlord's ring: its way in, how it swings, and the tag with the rent |
| `footer-peg.ts`, `hardware.ts` | The last peg, and the hooks, pegs and tags more than one section uses |

One renderer draws everything into ordinary canvases on the page, so nothing lags behind the scroll. One 3D unit is one CSS pixel on the page's surface.

`data-scene` on the hero says what is showing there: `still` (the picture), `entering` or `ready`. On `.l-page`, `data-3d` says whether the sections make room for models or show their flat version, and `data-models` turns from `starting` to `on` once every model is built. A browser that would have to draw it without a graphics card keeps the picture, because that would slow the whole page down.

## Distances

Distances are great-circle (haversine) from approximate coordinates. Until the exact address is shown, they are measured from the shifted point and rounded to half a kilometre (`shownDistance` in `services/visibility.ts`), so comparing several of them can't narrow the address down. Walking estimates assume 4.8 km/h with a 1.3× street detour factor, appear only within 1.5 km, and are labelled as estimates in the UI. Replace them with routed travel times when a routing API is available.

## Performance

- Route-level code splitting; vendor chunks (`react`, `router-query`, `radix`, `date`) split for long-term caching.
- Listing photos are local WebP (~960×720, 60–150 KB) with 320 and 640 wide copies, lazy loading and an eager/high-priority first image. After adding a photo to `public/photos`, run `npm run photos -w @kasya/web` to make its copies.
- Leaflet and its CSS load on demand.
- The landing page's scripts, styles and fonts are in its own chunks, so no other page downloads them. The 3D scene is another chunk (183 KB compressed, and it should stay under 185), loaded after the first paint and only where there's a graphics card. Its two fonts are asked for as soon as the route is opened (`app/layouts/landing-fonts.ts`).
- Search uses `keepPreviousData`, so filter changes don't flash skeletons.

## Accessibility

Semantic landmarks with a skip link. Focus moves to `<main>` on navigation. Radix handles focus traps in dialogs and sheets. `FormField` wires labels, descriptions and `aria-invalid` (via context, so wrapped inputs and Select triggers are labelled correctly). Every chip filter is a real checkbox or radio. Map markers are keyboard-focusable buttons. Reduced motion is respected globally. Lighthouse accessibility scored 100 on the previous homepage; the landing page that replaced it hasn't been scored yet.

## Testing

`frontend/web/e2e/smoke.spec.ts` covers search, filters, guards, the renter inquiry flow, landlord unit availability, viewing actions, property forms and profile, admin moderation and the 404 page, at desktop (1440×900) and mobile (390×844).

`e2e/landing.spec.ts` covers the landing page: the four answers, the sections that follow them, the landlords' part, getting around, reduced motion and window widths. The page has a version with 3D and one without, so this file runs on both, in projects of its own: `flat` and `flat-phone` never use a graphics card, `scene` and `scene-phone` always do.

`e2e/hero-keys.spec.ts` covers the keys in the hero: picking them up, carrying them, letting go, the still picture, and that nothing is cut off at nine window sizes. `e2e/scroll-story.spec.ts` covers everything 3D below it: that each place on the page looks the same however you got there, that no model is cut off on the way down, the flags, the rooms, the cash line, the landlord's ring, reduced motion, and losing the graphics card. Both measure the real models through three.js's developer tools events (`e2e/watch-three.ts`), run one test at a time in the `scene` project, and skip themselves on a computer without a graphics card. Run them alone with `npx playwright test --project=scene`.

`e2e/trust.spec.ts` covers what renters rely on being true: viewing dates, availability, hidden addresses, scrolling, maps, and the curfew and visitor filters. `e2e/essentials.spec.ts` covers finding and comparing places (distances, move-in costs, towns without listings, flooding), and the landlord and admin tasks that keep listings current. `e2e/light.spec.ts` covers lit windows, covers, the bed diagram, motion and reduced motion. `e2e/helpful.spec.ts` covers the family summary, notes, recently viewed, duplicating a room, shared photos and the landlord case panel. `e2e/signature.spec.ts` covers the house that grows with the property form, the walks on maps and the example house for landlords. `e2e/focus.spec.ts` checks where focus goes when a dialog without its own button closes. `e2e/rules/` holds tests of plain functions with no browser; run them alone with `npx playwright test --project=rules` from `frontend/web`. More than about six workers can overload a laptop and cause false timeouts (`--workers=6`).
