import { expect, test } from "@playwright/test"
import { fitListing, rankFits, type FitListing } from "@/lib/fit"
import { CASH_RANGE, RENT_RANGE, type Needs } from "@/lib/needs"
import type { RentalTerms, RentalUnit, University } from "@/types"

const NOW = Date.parse("2026-12-30T04:00:00Z")
const TODAY = "2026-12-01"
const LATER = "2027-02-01"

const needs = (patch: Partial<Needs> = {}): Needs => ({ rent: 3000, cash: 6000, people: 1, ...patch })

const bed = (patch: Partial<RentalUnit> = {}) =>
  ({ id: "u", name: "Room", status: "available", pricing: "per-bed", capacity: 4, occupiedBeds: 3, availableFrom: TODAY, monthlyRent: 2500, ...patch }) as RentalUnit
const whole = (patch: Partial<RentalUnit> = {}) => bed({ pricing: "per-unit", capacity: 2, occupiedBeds: 0, monthlyRent: 7500, ...patch })
const taken = (unit: RentalUnit) => ({ ...unit, status: "occupied", occupiedBeds: unit.capacity }) as RentalUnit

const near = (shortName: string, distanceKm: number, walkMinutes: number) => ({ university: { shortName } as University, distanceKm, walkMinutes })
const from = (label: string, distanceKm: number, walkMinutes: number) => ({ label, distanceKm, walkMinutes })

/** One open bed at ₱2,500, one month each of advance and deposit, no school close by. */
const place = (patch: Partial<Omit<FitListing, "terms">> & { terms?: Partial<RentalTerms> } = {}): FitListing => {
  const { terms, ...rest } = patch
  return {
    id: "place",
    type: "bedspace",
    units: [bed()],
    priceFrom: 2500,
    pricingBasis: "per-bed",
    exactLocation: false,
    availabilityConfirmedAt: "2026-12-20T00:00:00Z",
    terms: { advanceMonths: 1, depositMonths: 1, minimumStayMonths: 5, utilitiesIncluded: false, utilitiesNote: "", ...terms },
    ...rest,
  }
}

const fit = (listing: FitListing, wants: Partial<Needs> = {}) => fitListing(listing, needs(wants), NOW)
const reasons = (listing: FitListing, wants: Partial<Needs> = {}) => fit(listing, wants).reasons.map((reason) => reason.text)
const problems = (listing: FitListing, wants: Partial<Needs> = {}) => fit(listing, wants).problems.map((problem) => problem.text)

test("a bed under the rent and within the cash fits, and says so", () => {
  const result = fit(place())
  expect(result.fits).toBe(true)
  expect(result.each).toBe(2500)
  expect(result.moveIn).toBe(5000)
  expect(result.basis).toBe("bed")
  expect(result.reasons.map((reason) => reason.text)).toEqual(["₱500 under your rent", "₱5,000 to move in"])
  expect(result.problems).toEqual([])
})

test("rent: exactly right, under and over", () => {
  expect(reasons(place(), { rent: 2500 })).toContain("Right on your rent")
  expect(reasons(place(), { rent: 2750 })).toContain("₱250 under your rent")
  expect(problems(place(), { rent: 2000 })).toEqual(["₱500 over your rent"])
})

test("cash: enough to the peso, and short", () => {
  expect(problems(place(), { cash: 5000 })).toEqual([])
  expect(problems(place(), { cash: 4500 })).toEqual(["₱500 short to move in"])
  expect(problems(place({ terms: { advanceMonths: 2, depositMonths: 2 } }), { cash: 6000 })).toEqual(["₱4,000 short to move in"])
})

test("no advance and no deposit means nothing to pay on move-in day", () => {
  const free = place({ terms: { advanceMonths: 0, depositMonths: 0 } })
  expect(fit(free, { cash: 1500 }).moveIn).toBe(0)
  expect(reasons(free)).toContain("Nothing to pay before you move in")
})

test("the top of a slider means no limit", () => {
  const dear = place({ units: [whole({ capacity: 1, monthlyRent: 28_000 })], priceFrom: 28_000 })
  expect(problems(dear, { rent: RENT_RANGE.max, cash: CASH_RANGE.max })).toEqual([])
  expect(problems(dear, { rent: RENT_RANGE.max - RENT_RANGE.step, cash: CASH_RANGE.max })).toEqual(["₱13,250 over your rent"])
  expect(problems(dear, { rent: RENT_RANGE.max, cash: CASH_RANGE.max - CASH_RANGE.step })).toEqual(["₱16,500 short to move in"])
  // Nothing useful to say about rent when any rent will do.
  expect(reasons(dear, { rent: RENT_RANGE.max, cash: CASH_RANGE.max })).toEqual(["₱56,000 to move in"])
})

test("several people take the cheapest beds, and each one is told the highest of those rents", () => {
  const rooms = place({ units: [bed({ id: "a", monthlyRent: 2000, occupiedBeds: 3 }), bed({ id: "b", monthlyRent: 2600, occupiedBeds: 2 }), bed({ id: "c", monthlyRent: 4000, occupiedBeds: 0 })] })
  expect(fit(rooms).each).toBe(2000)
  expect(fit(rooms, { people: 2 }).each).toBe(2600)
  expect(fit(rooms, { people: 3 }).each).toBe(2600)
  expect(fit(rooms, { people: 4 }).each).toBe(4000)
  expect(fit(rooms, { people: 3 }).moveIn).toBe(5200)
  expect(reasons(rooms, { people: 3 })).toContain("Beds for all 3")
  expect(reasons(rooms)).not.toContain("Beds for all 1")
})

test("too few beds for everyone", () => {
  expect(problems(place(), { people: 3 })).toEqual(["No room for 3"])
  // Still priced, so the card has something to show.
  expect(fit(place(), { people: 3 }).each).toBe(2500)
  expect(fit(place(), { people: 3 }).basis).toBe("bed")
})

test("a whole unit is split between the people sharing it, rounded up", () => {
  const unit = place({ units: [whole({ capacity: 4, monthlyRent: 8000 })], priceFrom: 8000, pricingBasis: "per-unit" })
  const shared = fit(unit, { people: 3 })
  expect(shared.each).toBe(2667)
  expect(shared.moveIn).toBe(5334)
  expect(shared.basis).toBe("split")
  expect(shared.reasons.map((reason) => reason.text)).toContain("Sleeps 4")
  expect(fit(unit).basis).toBe("unit")
  expect(problems(unit, { people: 5 })).toContain("No room for 5")
})

test("the smallest price wins when beds and a whole unit both work", () => {
  const both = place({ units: [bed({ monthlyRent: 3000, occupiedBeds: 0 }), whole({ capacity: 4, monthlyRent: 8000 })] })
  expect(fit(both, { people: 2 })).toMatchObject({ each: 3000, basis: "bed" })
  expect(fit(both, { people: 4 })).toMatchObject({ each: 2000, basis: "split" })
})

test("a cheaper unit that's too small for the group is passed over", () => {
  const units = place({ units: [whole({ capacity: 1, monthlyRent: 3000 }), whole({ capacity: 3, monthlyRent: 9000 })] })
  expect(fit(units, { people: 3 })).toMatchObject({ each: 3000, basis: "split", fits: true })
})

test("only rooms open today count", () => {
  const mixed = place({ units: [bed({ monthlyRent: 1800, availableFrom: LATER }), bed({ monthlyRent: 2700 })], priceFrom: 1800 })
  expect(fit(mixed).each).toBe(2700)
  const later = place({ units: [bed({ availableFrom: LATER })] })
  expect(problems(later)).toEqual(["Opens soon"])
  const full = place({ units: [taken(bed())] })
  expect(problems(full)).toEqual(["Full right now"])
})

test("a place that isn't open says only that, not that there's no room too", () => {
  expect(problems(place({ units: [taken(bed())] }), { people: 4 })).toEqual(["Full right now"])
})

test("a chosen school is measured, and shown as roughly as the address is", () => {
  const hidden = place({ anchorDistance: from("PSU Lingayen", 0.5, 8) })
  expect(reasons(hidden)[0]).toBe("About 8 min walk to PSU Lingayen")
  expect(reasons(place({ anchorDistance: from("PSU Lingayen", 1.5, 24) }))[0]).toBe("About 24 min walk to PSU Lingayen")
  expect(problems(place({ anchorDistance: from("PSU Lingayen", 3.5, 57) }))).toEqual(["About 3.5 km from PSU Lingayen"])
  expect(problems(place({ exactLocation: true, anchorDistance: from("PSU Lingayen", 3.42, 56) }))).toEqual(["3.4 km from PSU Lingayen"])
})

test("with no school chosen, one close by is a plus and a far one is left out", () => {
  expect(reasons(place({ nearestUniversity: near("UdD", 0.25, 4) }))).toContain("About 4 min walk to UdD")
  expect(reasons(place({ nearestUniversity: near("UdD", 1, 16) })).join()).not.toContain("UdD")
  const chosen = place({ nearestUniversity: near("UdD", 0.25, 4), anchorDistance: from("LNU", 0.5, 8) })
  expect(reasons(chosen).join()).not.toContain("UdD")
})

test("problems come in the order that matters: open, room, rent, cash, school", () => {
  const worst = place({ units: [bed({ monthlyRent: 5000 })], priceFrom: 5000, anchorDistance: from("PSU Alaminos", 38, 618) })
  expect(fit(worst, { people: 2 }).problems.map((problem) => problem.about)).toEqual(["room", "rent", "cash", "school"])
})

test("the score follows the published sums", () => {
  // Two passes add 4, and a little comes off for the price.
  expect(fit(place()).score).toBeCloseTo(100 + 4 - 2500 / 4000, 5)
  // ₱500 over ₱2,000: 18 + 25% of 90. One pass left.
  expect(fit(place(), { rent: 2000 }).score).toBeCloseTo(100 - (18 + 22.5) + 2 - 2500 / 4000, 5)
  // ₱1,000 short of ₱4,000: 14 + 25% of 40.
  expect(fit(place(), { cash: 4000 }).score).toBeCloseTo(100 - (14 + 10) + 2 - 2500 / 4000, 5)
  expect(fit(place({ anchorDistance: from("LNU", 4, 65) })).score).toBeCloseTo(100 - (20 + 20) + 4 - 2500 / 4000 - 4 * 0.6, 5)
  expect(fit(place({ units: [taken(bed())] })).score).toBeCloseTo(100 - 90 + 4 - 2500 / 4000, 5)
})

test("one problem is enough to leave the group that fits, and the groups never mix", () => {
  const good = place({ id: "good", units: [bed({ monthlyRent: 2900 })] })
  const cheapButFull = place({ id: "full", units: [taken(bed({ monthlyRent: 1500 }))], priceFrom: 1500 })
  const { fitting, rest } = rankFits([cheapButFull, good], needs(), { sort: "rent", now: NOW })
  expect(fitting.map((item) => item.listing.id)).toEqual(["good"])
  expect(rest.map((item) => item.listing.id)).toEqual(["full"])
})

test("each way of sorting puts the right place first", () => {
  const near = place({ id: "near", units: [bed({ monthlyRent: 2900 })], anchorDistance: from("LNU", 0, 4), terms: { depositMonths: 0 }, availabilityConfirmedAt: "2026-12-01T00:00:00Z" })
  const cheap = place({ id: "cheap", units: [bed({ monthlyRent: 1800 })], anchorDistance: from("LNU", 1.5, 24), terms: { depositMonths: 2 }, availabilityConfirmedAt: "2026-12-10T00:00:00Z" })
  const fresh = place({ id: "fresh", units: [bed({ monthlyRent: 2950 })], anchorDistance: from("LNU", 1, 16), availabilityConfirmedAt: "2026-12-29T00:00:00Z" })
  const first = (sort: Parameters<typeof rankFits>[2]["sort"]) => rankFits([cheap, near, fresh], needs(), { sort, now: NOW }).fitting[0].listing.id
  expect(first("fit")).toBe("near")
  expect(first("rent")).toBe("cheap")
  expect(first("cash")).toBe("near")
  expect(first("near")).toBe("near")
  expect(first("confirmed")).toBe("fresh")
})

test("places that tie keep one steady order, whatever order they arrive in", () => {
  const twins = ["b", "a", "c"].map((id) => place({ id }))
  const order = (list: FitListing[]) => rankFits(list, needs(), { sort: "rent", now: NOW }).fitting.map((item) => item.listing.id)
  expect(order(twins)).toEqual(order([...twins].reverse()))
})

test("a kind narrows the list without changing how anything is judged", () => {
  const list = [place({ id: "bed" }), place({ id: "house", type: "house" })]
  const all = rankFits(list, needs(), { sort: "fit", now: NOW })
  const houses = rankFits(list, needs(), { sort: "fit", kind: "house", now: NOW })
  expect(all.fitting).toHaveLength(2)
  expect(houses.fitting.map((item) => item.listing.id)).toEqual(["house"])
  expect(houses.fitting[0].score).toBe(all.fitting.find((item) => item.listing.id === "house")?.score)
})
