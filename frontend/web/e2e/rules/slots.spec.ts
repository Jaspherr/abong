import { expect, test } from "@playwright/test"
import { slotCounts } from "@/lib/availability"
import type { RentalUnit } from "@/types"

const NOW = Date.parse("2026-12-27T12:00:00+08:00")
const unit = (patch: Partial<RentalUnit>) =>
  ({ status: "available", pricing: "per-bed", capacity: 4, occupiedBeds: 0, availableFrom: "2026-12-01", ...patch }) as RentalUnit
const whole = (patch: Partial<RentalUnit>) => unit({ pricing: "per-unit", capacity: 2, ...patch })

test("a slot is one bed in a per-person room, or one whole unit", () => {
  // Santos Boarding House: a 4-bed room with 3 taken, a taken private room, a 2-bed room with 1 taken, an open studio for two.
  const units = [
    unit({ capacity: 4, occupiedBeds: 3 }),
    whole({ capacity: 1, occupiedBeds: 1, status: "occupied" }),
    unit({ capacity: 2, occupiedBeds: 1 }),
    whole({}),
  ]
  expect(slotCounts(units, NOW)).toEqual({ open: 3, soon: 0, taken: 5, total: 8 })
})

test("a room that frees up later is taken now and counted as soon, not open", () => {
  const later = whole({ capacity: 1, occupiedBeds: 1, availableFrom: "2027-01-20" })
  expect(slotCounts([later], NOW)).toEqual({ open: 0, soon: 1, taken: 0, total: 1 })
  expect(slotCounts([later, whole({})], NOW)).toEqual({ open: 1, soon: 1, taken: 0, total: 2 })
})

test("reserved and under-repair rooms are neither open nor taken", () => {
  expect(slotCounts([unit({ status: "reserved", occupiedBeds: 1 })], NOW)).toEqual({ open: 0, soon: 0, taken: 1, total: 4 })
  expect(slotCounts([whole({ status: "maintenance" })], NOW)).toEqual({ open: 0, soon: 0, taken: 0, total: 1 })
})

test("marked occupied means every bed is taken, and counts never pass the total", () => {
  expect(slotCounts([unit({ status: "occupied", occupiedBeds: 1 })], NOW)).toEqual({ open: 0, soon: 0, taken: 4, total: 4 })
  expect(slotCounts([unit({ occupiedBeds: 9 })], NOW)).toEqual({ open: 0, soon: 0, taken: 4, total: 4 })
  expect(slotCounts([], NOW)).toEqual({ open: 0, soon: 0, taken: 0, total: 0 })
})
