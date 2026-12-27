import { expect, test } from "@playwright/test"
import { questionsToAsk } from "@/features/inquiries/message-suggestions"
import type { Listing, RentalUnit } from "@/types"

const NOW = Date.parse("2026-12-27T12:00:00+08:00")
const unit = { id: "u1", floorAreaSqm: 12 } as RentalUnit

/** A listing that has answered everything. */
const answered = {
  units: [unit],
  terms: { utilitiesIncluded: true, utilitiesNote: "All included." },
  rules: { curfew: null },
  flood: { street: "never", floor: "upper" },
  availabilityConfirmedAt: new Date(NOW - 86_400_000).toISOString(),
} as unknown as Listing
const listing = (patch: Partial<Listing>) => ({ ...answered, ...patch }) as Listing

test("a listing that answers everything suggests nothing", () => {
  expect(questionsToAsk(answered, undefined, NOW)).toEqual([])
})

test("each missing answer brings its own question", () => {
  expect(questionsToAsk(listing({ rules: {} as Listing["rules"] }), undefined, NOW)).toEqual(["Is there a curfew?"])
  expect(questionsToAsk(listing({ flood: undefined }), undefined, NOW)).toEqual([
    "Does the street flood in the rainy season?",
    "Which floor is the room on?",
  ])
  expect(questionsToAsk(listing({ flood: { street: "ankle" } }), undefined, NOW)).toEqual(["Which floor is the room on?"])
})

test("utilities that aren't in the rent ask what they cost, not whether they're included", () => {
  const terms = { utilitiesIncluded: false, utilitiesNote: "Electricity sub-metered." } as Listing["terms"]
  expect(questionsToAsk(listing({ terms }), undefined, NOW)).toEqual(["About how much are the utility bills each month?"])
})

test("availability is only asked about when it hasn't been confirmed lately", () => {
  const old = new Date(NOW - 30 * 86_400_000).toISOString()
  expect(questionsToAsk(listing({ availabilityConfirmedAt: old }), undefined, NOW)).toEqual(["Is this still available?"])
})

test("room size is asked about only for the chosen room", () => {
  const unsized = { id: "u2" } as RentalUnit
  const two = listing({ units: [unit, unsized] })
  expect(questionsToAsk(two, undefined, NOW)).toEqual([])
  expect(questionsToAsk(two, "u1", NOW)).toEqual([])
  expect(questionsToAsk(two, "u2", NOW)).toEqual(["How big is the room?"])
})

test("no more than four at once", () => {
  const bare = listing({
    rules: {} as Listing["rules"],
    flood: undefined,
    terms: { utilitiesIncluded: false, utilitiesNote: "" } as Listing["terms"],
    availabilityConfirmedAt: new Date(NOW - 60 * 86_400_000).toISOString(),
  })
  expect(questionsToAsk(bare, undefined, NOW)).toHaveLength(4)
})
