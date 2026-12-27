# Design system

## Direction

A housing platform for students, workers and families has to earn trust before it delights. The interface is calm, legible and specific to Pangasinan. Boldness is spent on one idea, "the light is on": a lit gold window means a slot is open, on the homepage drawings, on covers without a photo and on the map of Pangasinan, where each town is an entry point into search. Everything else stays quiet.

Avoided on purpose: Airbnb-style imagery-first layouts, gradient washes, all-caps eyebrow labels, and generic roof-shaped logos.

## Brand

| Token | Value | Use |
|---|---|---|
| `--brand-green` | `#1c5b45` | Primary actions, links, focus ring |
| `--brand-green-deep` | `#144634` | Primary hover |
| `--brand-ink` | `#17191c` | Text, dark surfaces (footer, trust section) |
| `--brand-ground` | `#f6f6f3` | Page background. Warm white |
| `--brand-amber` | `#d99a0b` | An open slot, and nothing else |
| `--brand-line` | `#e3e3de` | Hairlines |

**Gold means open.** `mango` (the amber) appears only where a bed, room or unit is free. Don't use it for counts, warnings, charts or decoration, and always put words beside it.

**Logo:** an arched doorway inside a rounded tile. It's an open door rather than a roof (`components/common/logo.tsx`, `public/favicon.svg`).

To rebrand, change the `--brand-*` values in `src/index.css`, the logo component, and `BRAND` in `src/constants/app.ts`.

## Semantic colours

Components use semantic tokens only: `primary`, `secondary`, `muted`, `accent`, `mango`, `success`, `warning`, `destructive`, `info`, each with a `-soft` background variant where needed.

Status meaning is fixed app-wide through `constants/status.ts` → `Tone` → `StatusBadge`:

| Tone | Meaning |
|---|---|
| success | Live, verified, confirmed, available |
| warning | Waiting on someone (pending review, pending viewing). Dark grey, because gold means open |
| danger | Rejected, suspended, needs intervention |
| info | Needs an update from the landlord |
| neutral | Draft, archived, completed, occupied |
| brand | Informational labels (property type) |

## Typography

- **Bricolage Grotesque** (variable) for headings and numbers in stat tiles: characterful, slightly condensed, signage-like.
- **Figtree** (variable) for UI and body text.
- Headings use `text-balance` and tight tracking; paragraphs use `text-pretty`. Numbers in tables and prices use tabular figures (`.tabular`).
- Both fonts are self-hosted via Fontsource, with no third-party font requests.

## Shape, depth, spacing

- Base radius `0.75rem`. Cards and sheets `rounded-2xl`, hero panels `rounded-3xl`, controls `rounded-lg`, chips `rounded-full`.
- Two shadows only: `shadow-card` (resting surfaces) and `shadow-raised` (hover, floating panels, the search form).
- Controls are 40px tall (`h-10`) for comfortable touch; large CTAs are 48px.
- Page container: `container-page` (max 84rem, 16/24/32px gutters).
- Homepage sections: `min-h-section` fills the screen below the header, capped at 64rem so large monitors don't get empty space. It's a minimum, so longer sections keep growing. Short sections give the extra height to their content (`min-h-section-body`, or a photo with `flex-1`) rather than to blank space.

## Components

shadcn/ui primitives in `components/ui` are kept close to upstream but resized and re-toned. `Input`, `Textarea` and `SelectTrigger` read `FormFieldContext` for labelling. Product-level pieces live in `components/common`:

- `ListingCover` / `ListingThumb` (`features/listings/listing-cover.tsx`): a listing's own photo, or a line drawing of its type with one lit window per open slot. A stock interior is never a cover. Say which it is with `CoverLabel`
- `LineHouse`: the small house. Unlit for "nothing here yet" (`EmptyState` without an `icon`), lit when something is open
- `ListingCard` / `ListingMiniCard`: cover, type and town, name, distance to nearest school (with a walk estimate when close), up to three highlights, price with unit (`/ month` or `/ person`), availability
- `BuildingHouse` (`features/landlord/building-house.tsx`): gains one part for each finished section of the add-property form. Its windows are never gold, because nothing is open yet
- `OpeningHouse` (`features/landlord/opening-house.tsx`): the example house on the landlords' page, seen from the street, with its front off, or floor by floor. It says it's an example, and its lit windows, gold beds and words come from one list
- `StatusBadge` / `MetaBadge`, `VerifiedBadge`, `AvailabilityConfirmed`
- `EmptyState` (with page-level `h1` option), `ErrorState`, skeleton set. Placeholders fill the screen (`PageSkeleton`) until what a page shows first has arrived, so nothing moves while it loads
- `PageHeader`, `SectionHeading`, `Pagination`, `UserAvatar` (initials only; demo data never uses faces)

## Motion

One entrance per page (`animate-rise`, 320ms, soft ease-out). Everything else responds to input, and hover stays quiet: colours fade in 150ms on one shared curve (`--default-transition-*` in `index.css`), cards change border and shadow without moving, card photos zoom to 1.03 and shift 4px inside their frame over 400ms (`<Photo hoverZoom />`), arrows nudge 2px, and buttons press to 0.98. Things that change state move once. Windows light 70ms apart over 420ms each. The rest take 120 to 300ms: search results slide to their new place (`useListMotion`), a viewing's line draws on to its next step, and the next item in an admin queue slides up. A cover travels from its card to the listing page, and a photo from its tile to the viewer, through View Transitions (`lib/view-transition.ts`); browsers without them open the page as before.

Three things play when they're first seen (`useSeen`): towns rise on the homepage map, the example house opens once, and on the first homepage visit of a browser session the logo's arch opens onto the first photo (`DoorReveal`). That arch covers the photo only, never the headline, search or price, and holds only while the photo itself is loading. The rooms of the hero house shift up to 4px as a mouse crosses the hero. Depth stays this small: no tilting cards, scroll-locked sections or page loaders.

Movement is gated with `motion-safe:`, and `prefers-reduced-motion` also shortens every transition and animation globally.

## Copy

Plain, local and specific: "boarding house", "bedspace", "CR", "advance", "deposit", "curfew". Buttons say what happens ("Send request", "Mark resolved"). Errors say what to do next. Money is always `₱` with thousands separators (`Intl.NumberFormat("en-PH")`).
