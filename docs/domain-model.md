# Domain model

Types live in `frontend/web/src/types`. They're written to move into `shared/` once the backend exists.

```text
User (role: renter | landlord | admin)
├── RenterProfile          occupation, school, budget, move-in date
└── LandlordProfile        display name, response stats, verifications{identity, contact, property}
        │
        └── Property       one building/house; address, coordinates, photos, amenities,
            │              gender policy, house rules, rental terms, status, property verification
            └── RentalUnit room / bedspace set / studio / whole house
                           arrangement (private|shared), pricing (per-unit|per-bed),
                           monthlyRent, capacity, occupiedBeds, status, availableFrom

Listing = Property + computed public fields
          priceFrom/To + pricingBasis (from the cheapest open unit), slots,
          isVerified (identity + property verified), nearest university with distance,
          exactLocation (false for most viewers: no street, only a rough point, and rounded distances)

Inquiry          renter ↔ landlord thread about a listing (optional unit), messages[], unread counts
ViewingRequest   date, time, optional unit and note; pending → confirmed|declined → completed|cancelled,
                 plus what each side said about a past viewing (outcome)
Favorite         listing id + saved time
SavedSearch      named SearchFilters
Report           listing, reason, details, status: open → investigating → resolved|dismissed
VerificationRequest  landlord, type, optional property, documents (names only), status, reviewer note
ActivityEvent, AdminMetric, Notification
Municipality, University, Landmark   reference data with coordinates
```

## Slots

A slot is one bed in a per-person room, or one whole unit. `slotCounts()` in `lib/availability.ts` is the only place slots are counted (`open`, `soon`, `taken`, `total`), so the card, the listing and the landlord's pages can't disagree.

## Money

`lib/move-in.ts` works out every move-in figure. `moveInEstimate()` is advance plus deposit on the cheapest open unit. The cost planner does the same for one chosen room, and marks each line as stated by the landlord, estimated from that, or something to ask. Typical rents (`lib/rents.ts`) keep per-person and whole-unit prices apart, and are left out below three listings.

## Status lifecycles

**Listing (`Property.status`):** `draft → pending-review → active`, with `rejected`, `suspended` and `archived` as side states. The admin "request changes" action sends a listing back to `draft`.

A listing is public only when its status is `active` and its landlord's account isn't suspended or deactivated; this is worked out from the account, so reactivating restores the listing. On a live listing, changing the address or a unit's rent, or adding a unit, sends it back to `pending-review`. Other edits stay live. `submittedAt` records when a listing joined the queue, which is what admins see as its wait.

**Unit:** `available | occupied | reserved | maintenance`. Setting a unit occupied fills its beds; changing availability refreshes the property's "availability confirmed" timestamp. A confirmation older than 21 days is stale (`lib/availability.ts`).

**Viewing:** screens never use the stored status alone. `viewingStage()` in `lib/viewing-stage.ts` combines it with the date and time in Manila: a `pending` request whose time has passed is *expired*, and a `confirmed` one asks each side whether it happened. The landlord's "Yes" stores `completed`, which opens the review; other answers are kept in `outcome`. A landlord's new time is `confirmed` at once, and a renter's goes back to `pending`.

**Verification:** `not-started → pending → verified | rejected | needs-update`. A listing shows **Verified** only when the landlord's identity *and* the property are verified.

## House rules

`rules.curfew` has three meanings: a time such as `"10:00 PM"`, `null` when the landlord says there's none, and missing when they haven't said. Only `null` may be shown or filtered as "No curfew".

## Flooding

`flood.street` (`never | ankle | knee`) and `flood.floor` (`ground | upper | both`) are the landlord's own statement and are shown that way. A missing answer means they haven't said, so it is never shown or filtered as dry.

## Photos

`photo.sample` marks the demo's stock photos, which the UI labels "Sample photo", and says whether one shows a `building` or a `room`. A stock room is never used as a cover. Photos a landlord adds don't have it.

## Search filters

`SearchFilters` (URL-serialised): `location` (town slug), `barangay` (slug of a barangay in that town), or `near` (school slug or landmark id), `types[]`, `priceMin/Max`, `arrangement`, `gender` (female/male includes co-ed), `amenities[]` (unit-level facts like private CR and aircon count), `maxMinStay`, `curfew` (`none`, or `late` for 10 PM or later, which includes no curfew), `visitors` (`allowed`), `flood` (`never`, or `ankle` which includes never), `upstairs`, `availableNow`, `verifiedOnly`, `sort` (including `move-in` for the lowest move-in cost, and `distance`).
