import { expect, test } from "@playwright/test"
import { properties } from "@/data/properties"
import { slotCounts } from "@/lib/availability"
import { litWindows, openByType, openLine } from "@/lib/open-slots"
import type { Property, RentalUnit } from "@/types"

const NOW = Date.parse("2026-12-27T12:00:00+08:00")
const unit = (patch: Partial<RentalUnit>) =>
  ({ status: "available", pricing: "per-bed", capacity: 4, occupiedBeds: 0, monthlyRent: 2000, availableFrom: "2026-12-01", ...patch }) as RentalUnit
const place = (type: Property["type"], units: RentalUnit[]) => ({ type, units })

test("open slots are added up for each type, over the places that have one", () => {
  const summary = openByType(
    [
      place("boarding-house", [unit({ occupiedBeds: 1 }), unit({ occupiedBeds: 4, monthlyRent: 1200 })]),
      place("boarding-house", [unit({ capacity: 2, monthlyRent: 1800 })]),
      place("boarding-house", [unit({ occupiedBeds: 4, monthlyRent: 900 })]),
    ],
    NOW,
  )["boarding-house"]
  // The cheapest open bed sets the price. A cheaper one that's taken doesn't.
  expect(summary).toEqual({ open: 5, places: 2, priceFrom: 1800, basis: "per-bed", perBed: true })
})

test("a room that opens later isn't counted as open", () => {
  const later = [place("room", [unit({ availableFrom: "2027-01-15" })])]
  expect(openByType(later, NOW).room).toEqual({ open: 0, places: 0, priceFrom: null, basis: null, perBed: false })
})

test("the sentence uses the right words for each type", () => {
  const beds = { priceFrom: 1800, basis: "per-bed", perBed: true } as const
  const whole = { priceFrom: 6500, basis: "per-unit", perBed: false } as const
  expect(openLine("boarding-house", { open: 8, places: 3, ...beds })).toBe("8 slots open across 3 boarding houses, from ₱1,800 per person")
  expect(openLine("boarding-house", { open: 1, places: 1, ...beds })).toBe("1 slot open in 1 boarding house, from ₱1,800 per person")
  expect(openLine("bedspace", { open: 6, places: 2, ...beds })).toBe("6 slots open across 2 places, from ₱1,800 per person")
  expect(openLine("apartment", { open: 5, places: 2, ...whole })).toBe("5 apartments open across 2 places, from ₱6,500 per month")
  expect(openLine("apartment", { open: 1, places: 1, ...whole })).toBe("1 apartment open, from ₱6,500 per month")
  expect(openLine("house", { open: 2, places: 2, ...whole })).toBe("2 houses open, from ₱6,500 per month")
  expect(openLine("condominium", { open: 0, places: 0, priceFrom: null, basis: null, perBed: false })).toBe("No condo units open right now")
  expect(openLine("dormitory", { open: 0, places: 0, priceFrom: null, basis: null, perBed: false })).toBe("No slots open in dormitories right now")
})

test("one window lights for each open slot, and never more windows than there are", () => {
  const lit = (open: number, windows: number) => litWindows(open, windows).filter(Boolean).length
  expect([lit(0, 8), lit(3, 8), lit(8, 8), lit(30, 8)]).toEqual([0, 3, 8, 8])
  expect([lit(5, 11), lit(20, 22), lit(1, 1), lit(4, 0)]).toEqual([5, 20, 1, 0])
  expect(litWindows(3, 8)).toHaveLength(8)
  expect(litWindows(3, 8), "the same windows every time").toEqual(litWindows(3, 8))
})

test("the demo's own totals agree with the shared slot count", () => {
  const active = properties.filter((p) => p.status === "active")
  const byType = Object.values(openByType(active)).reduce((sum, type) => sum + type.open, 0)
  expect(byType).toBe(slotCounts(active.flatMap((p) => p.units)).open)
})
