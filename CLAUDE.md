# CLAUDE.md

Working notes for AI agents and contributors on Kasya, a long-term rental marketplace for Pangasinan, Philippines.

## Repo

- npm workspaces; only `frontend/web` is implemented. `backend/`, `shared/`, `frontend/mobile`, `frontend/admin` are documented placeholders. Don't add code there without being asked.
- Run commands from the repo root: `npm run dev | build | typecheck | lint | check | test:e2e`.
- Windows dev environment; the scripts are cross-platform.
- To pick a dev port, run `npx vite --port <n> --strictPort` from `frontend/web`. `npm run dev -- --port …` doesn't forward the flags through the workspace script (Vite treats the number as its root). A second Vite instance also re-optimizes the shared dependency cache, which leaves an already-running server failing with 504 "Outdated Optimize Dep" until it restarts.

## Web app conventions (`frontend/web/src`)

- **Layering:** `pages → features → components/services`. Pages compose; features hold domain logic; `components/` is domain-agnostic. Never import `data/` or `services/mock/` outside `services/`.
- **Data:** add or modify data access in `services/*.service.ts` (async, returns domain types), consume it via TanStack Query hooks with keys from `lib/query.ts` (`qk`), and invalidate by domain prefix after mutations.
- **Routes:** add to `app/router/routes.tsx`. Page modules export `{ XPage as Component }` for lazy loading and call `useDocumentTitle()`.
- **Labels and statuses:** use `constants/listing.ts` and `constants/status.ts`. Don't hardcode status colours; use `StatusBadge`/`MetaBadge` with a `Tone`.
- **Forms:** wrap controls in `FormField` (label, hint, error; ARIA comes via context) and use `useFormState` for validation. Validate on submit, then on blur.
- **Styling:** Tailwind with semantic tokens from `index.css` (`bg-primary`, `text-muted-foreground`, `bg-success-soft`…). Gold (`mango`) marks an open slot and nothing else. No raw hex in components. Fonts: `font-heading` (Bricolage Grotesque) and default sans (Figtree).
- **Type scale:** headings use `type-display | type-page-title | type-section-title | type-subsection | type-card-title`; text uses `text-caption` (12px, the floor) `text-meta` (13) `text-body` (15) `text-lead` (17); prices and metrics use `font-display` with `text-price`/`text-metric`. No one-off `text-[…]` sizes. New size tokens must also be registered in `lib/utils.ts`, or `cn()` drops them as colours.
- **Landing page (`/`) only:** it has its own look, in `features/landing/` with `l-*` classes and `--l-*` tokens under `data-landing`. Yellow is the brand colour there, the fonts are Funnel Display and Funnel Sans, and sections may follow the scroll. The styling, type scale and hover rules here are for every other page. Don't import `features/landing/` outside its layout and home page. three.js belongs in `features/landing/scene/` only, with no React in there. Its headline and keys are also in `index.html` (`build-plugins/landing-start.ts`), so change them in `features/landing/first-screen.ts`. Read "Landing page" in `docs/design-system.md` before changing it.
- **Money and dates:** `formatPeso`, `formatDate`, `formatRelative`, `daysSince` from `lib/format.ts`. Don't call `Date.now()` inside component bodies (lint rule).
- **Copy:** sentence case, plain local terms (CR, bedspace, advance, deposit). No all-caps labels, no "·"-joined metadata strings, no arrows in button text.
- **Accessibility:** icon-only buttons need `aria-label`; decorative icons get `aria-hidden`. Keep the skip link and `main#main` focus behaviour intact.
- **Hover and motion:** links, buttons and labels already fade their colours (base rule in `index.css`), and a bare `transition-colors` or `transition-transform` gets the shared 150ms timing, so don't add `duration-*` to them. Hover must not move the thing being hovered (it flickers at the edges). Use `<Photo hoverZoom />` for card photos, never a transition in `imgClassName`. Gate movement with `motion-safe:`. In a custom `transition-[…]` list, name `scale` or `translate`, not `transform`: Tailwind's `scale-*` and `translate-*` set those properties, so listing `transform` makes them snap. Elements inside a `group` need their own `transition-colors`.
- **Money facts have one source of truth:** utilities live in `terms.utilitiesIncluded` and `terms.utilitiesNote`, never in the amenity list. Show move-in money with `moveInEstimate()` from `lib/move-in.ts` and label it as an estimate.
- **Admin pages:** start with `AdminPageHeader` (`features/admin/admin-page-header.tsx`), with at most one `HeaderMetric`. `ReviewSplit`'s height assumes this header, so a taller one makes the page scroll.
- **Mock-data honesty:** listings and people are fictional; coordinates are approximate; walking times are estimates. Keep the UI wording consistent with that.

## Verification checklist

1. `npm run check` (typecheck, lint with zero warnings, build)
2. `npm run test:e2e`
3. Inspect changed screens at 320, 390, 768, 1024 and 1440 widths; there should be no horizontal scroll. Playwright hides scrollbars unless launched with `ignoreDefaultArgs: ["--hide-scrollbars"]`, so test widths and scrollbar styling with that on. Single-column grids need `grid-cols-1` so truncated text can't widen the track.

`docs/product-audit.md` holds the latest audit, with open issues ranked by severity.
