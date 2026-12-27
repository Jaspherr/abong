import { expect, test } from "@playwright/test"
import { properties } from "@/data/properties"
import { bedStates, slotCounts } from "@/lib/availability"
import type { RentalUnit } from "@/types"

const NOW = Date.parse("2026-12-27T12:00:00+08:00")
const unit = (patch: Partial<RentalUnit>) =>
  ({ status: "available", pricing: "per-bed", capacity: 4, occupiedBeds: 1, monthlyRent: 2000, availableFrom: "2026-12-01", ...patch }) as RentalUnit
const beds = (patch: Partial<RentalUnit>) => bedStates(unit(patch), NOW)

test("a shared room shows its taken beds first, then the open ones", () => {
  expect(beds({})).toEqual(["taken", "open", "open", "open"])
  expect(beds({ occupiedBeds: 4 })).toEqual(["taken", "taken", "taken", "taken"])
  // More people than beds is bad data, not extra beds.
  expect(beds({ occupiedBeds: 9 })).toHaveLength(4)
})

test("a bed isn't open while its room is reserved, under repair or free only later", () => {
  expect(beds({ availableFrom: "2027-01-15" })).toEqual(["taken", "later", "later", "later"])
  expect(beds({ status: "reserved" })).toEqual(["taken", "later", "later", "later"])
  expect(beds({ status: "maintenance", occupiedBeds: 0 })).toEqual(["later", "later", "later", "later"])
  expect(beds({ status: "occupied", occupiedBeds: 0 })).toEqual(["taken", "taken", "taken", "taken"])
})

test("a whole unit is one slot however many people it fits, so it's one bed", () => {
  expect(beds({ pricing: "per-unit", capacity: 2, occupiedBeds: 0 })).toEqual(["open"])
  expect(beds({ pricing: "per-unit", capacity: 2, status: "occupied" })).toEqual(["taken"])
  expect(beds({ pricing: "per-unit", capacity: 2, availableFrom: "2027-01-15" })).toEqual(["later"])
})

test("the beds drawn as open are the slots counted as open", () => {
  for (const { units } of properties) {
    const drawn = units.flatMap((u) => bedStates(u))
    expect(drawn.filter((bed) => bed === "open")).toHaveLength(slotCounts(units).open)
    expect(drawn).toHaveLength(slotCounts(units).total)
  }
})
