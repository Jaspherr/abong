import { expect, test } from "@playwright/test"
import { cheapestRent, typicalRent } from "@/lib/rents"
import type { RentalUnit } from "@/types"

const bed = (monthlyRent: number, patch: Partial<RentalUnit> = {}) =>
  ({ status: "available", pricing: "per-bed", capacity: 4, occupiedBeds: 0, availableFrom: "2026-01-01", monthlyRent, ...patch }) as RentalUnit
const whole = (monthlyRent: number, patch: Partial<RentalUnit> = {}) => bed(monthlyRent, { pricing: "per-unit", capacity: 2, ...patch })
const place = (...units: RentalUnit[]) => ({ units })

test("per-person beds and whole units are never mixed", () => {
  const places = [place(bed(1500)), place(bed(2000)), place(bed(2500)), place(whole(8000)), place(whole(12000)), place(whole(22000))]
  expect(typicalRent(places, "per-bed")).toBe(2000)
  expect(typicalRent(places, "per-unit")).toBe(12000)
})

test("a figure needs at least 3 places", () => {
  expect(typicalRent([place(bed(1500)), place(bed(2000))], "per-bed")).toBeNull()
  expect(typicalRent([], "per-unit")).toBeNull()
  // One place with three beds is still one place.
  expect(typicalRent([place(bed(1500), bed(1600), bed(1700))], "per-bed")).toBeNull()
})

test("an even number of places uses the middle of the two in between", () => {
  expect(typicalRent([place(bed(1500)), place(bed(2000)), place(bed(3000)), place(bed(4000))], "per-bed")).toBe(2500)
})

test("a place counts once in each group, at its cheapest open rent", () => {
  expect(cheapestRent([bed(2000, { occupiedBeds: 4 }), bed(2600), whole(7000)], "per-bed")).toBe(2600)
  // Nothing open: the lowest rent it charges still says what the area costs.
  expect(cheapestRent([bed(2000, { occupiedBeds: 4 })], "per-bed")).toBe(2000)
  expect(cheapestRent([whole(7000)], "per-bed")).toBeNull()
})
