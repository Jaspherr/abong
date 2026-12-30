# Design system

## Direction

A housing platform for students, workers and families has to earn trust before it delights. The interface is calm, legible and specific to Pangasinan. Boldness is spent on one idea, "the light is on": a lit gold window means a slot is open, on covers without a photo and on the example house for landlords. Everything else stays quiet.

The landing page at `/` has a look of its own. What's different there is under [Landing page](#landing-page), and it applies nowhere else.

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

The example house on the landlords' page opens once, when it's first seen (`useSeen`). Depth stays this small: no tilting cards, scroll-locked sections or page loaders.

Movement is gated with `motion-safe:`, and `prefers-reduced-motion` also shortens every transition and animation globally.

## Landing page

Only for `/`. Its code is in `features/landing/`, with its layout in `app/layouts/landing-layout.tsx`. Don't use its classes, fonts or colours on other pages.

**Idea:** a renter answers four questions (rent, move-in cash, people, school) and their answers cut a key. The page then shows which places that key fits, and says plainly what stands in the way of the others.

| Token | Value | Use |
|---|---|---|
| `--l-yellow` | `#ffcf24` | The brand colour. On white or grey it marks what fits, what is free or what is yours |
| `--l-ink` | `#14161f` | Text, buttons, the landlords' section |
| `--l-ground` | yellow, 3% in `#f7f6f4` | Page background |
| `--l-over` | `#b8321c` | Over budget (`--l-ink-over` on ink) |
| `--l-focus` | `#2b55e0` | Focus ring, because yellow and ink are both taken. On the ink section it's yellow |

These rules differ from the rest of the app:

- **Yellow isn't only for open slots.** It's the ground of the first screen and the footer. Everywhere else in the app, gold still means open.
- **Fonts:** Funnel Display for headings and prices, Funnel Sans for text. Both are self-hosted and load only with this page.
- **Sizes:** `l-*` classes set their own sizes, which grow with the window up to 2080px of content. 12px is still the smallest.
- **The entrance** has two versions with the same timing. Opened from an address bar or a link, the headline and the keys can be seen from the first moment and only move into place, so a slow phone never shows an empty page (`data-entrance="early"`). Reached from another page of the app, they also fade in (`"true"`).
- **Motion:** one entrance per visit, sections that follow the scroll, and cards that move to their new place when an answer changes. Movement tied to the scroll works out its position from where things are, never from how far the page has moved, so jumps, resizing and Back land right (`motion/use-scroll-effect.ts`). Scrolling itself is never taken over.
- **Nothing being read moves.** When an answer re-sorts the places, `HoldPlace` keeps the section on screen still. The browser's own scroll anchoring is off here, because it can't follow moving cards.
- **Reduced motion:** no entrance and no transitions, and the keys lie still. Every section shows its finished state, and none is taller than its content.

How the look is applied:

- The layout puts `data-landing` on `<html>`, and `landing.css` gives the semantic tokens new values under it. That's how shared parts such as `Button`, `Select` and toasts pick the look up, including the ones drawn outside the page's own tree.
- The page's classes start with `l-` and sit in `@layer components`. The few rules that restyle a shared component have to beat its utility classes, so they're outside the layer, at the end of the file.
- Measure in a `ResizeObserver` or an animation frame, not straight in a layout effect. Doing it earlier makes the browser lay out the whole page twice, which took a second on a slow phone.

### The keys in the hero

The keys are drawn in 3D and can be picked up and carried anywhere on the first screen. They're decoration: hidden from screen readers, not focusable, and nothing depends on them.

- **The pose, light, metal and weight are tuned by hand.** The values in `features/landing/scene/` came from the approved prototype. Change them only by looking at the result.
- **Shadow and keys are on separate layers.** The shadow stays on the page, under the words. The keys come in front of everything while they're away from their place.
- **Never cut off.** Only the area around the keys is drawn, and it's worked out from the models. A new piece on the ring needs an outline in `outlines.ts`, or it can't be picked up.
- **A control always wins**, unless the keys are in front of it. Letting go over a button never presses it.
- **With less motion** they follow the hand without swinging and fade back into place.
- **The still pictures** (`public/landing/hero-keys-still.webp`, and `-phone` up to 860px) show until the 3D is ready, and stay where it can't be drawn. They're pictures of the live keys at rest, placed by the same numbers (`.l-keys img` in `landing.css`). If the pose, light or metal changes, make them again: with reduced motion on, take the area from 0.72 left of the ring and 0.42 above it, 3.42 wide (3.52 for phones, where the shadow reaches further) and 2.78 high, in key units. Leave room around the keys in the window you take them in, because its edge cuts the shadow too.

### The key's way down the page

The renter's own key leaves the hero as the page is scrolled and stops where it means something. There is only ever one of it: while it's on its way, its place in the hero is empty.

| Stop | What it says |
|---|---|
| The best fit's card (wide windows) | It turns in the lock: this is the place it fits |
| The house, cut open | It stands on a free bed. Every other free bed has a plain key |
| The streets around the school | It stands on the best fit |
| The cash line | It hangs from the amount, and pulling it moves the line |
| The landlord's ring | One key is one open bed. The tag is the rent, and turns over to "Full" |

The page ends with the whole set on a peg, and a small key for each of the last places the renter saved.

- **The scroll decides, never a timer.** Each stop works out how far the key has come from where its section is now. Between stops the key follows closely, so a quick scroll looks smooth. After a long jump, when it would have to come from outside the window, it's simply there. In a tall window two sections show at once, so the key waits at each stop until that section has been seen.
- **Models are drawn from the data.** The house has the listing's own rooms and beds, the streets come from the town's file, and the nine kinds of home stand in the order of their buttons. Nothing on a model is invented, and the house says it isn't the real floor plan.
- **Words stay words.** Prices, names and controls are ordinary HTML over or beside the models, so they can be read, pressed and reached with the keyboard. The scene only moves them. Each flag looks for a height where it covers no other flag, the school's name, the credit or the key.
- **Every section has a flat version** (line drawings, the room list, the street plan, the bars), for browsers that can't draw the models. A change to one has to work in both.
- **On a phone** the key skips the lock, the rooms scroll sideways, and the landlord's keys can't be dragged, because a finger there scrolls the page.

**Honesty:** the landlords' card is labelled as an example with a sample photo. Prices worked out from terms are estimates. The dashes on the street plan are straight-line estimates, and each place is a shaded circle, not a point.

## Copy

Plain, local and specific: "boarding house", "bedspace", "CR", "advance", "deposit", "curfew". Buttons say what happens ("Send request", "Mark resolved"). Errors say what to do next. Money is always `₱` with thousands separators (`Intl.NumberFormat("en-PH")`).
