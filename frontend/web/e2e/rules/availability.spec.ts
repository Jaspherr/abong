import { expect, test } from "@playwright/test"
import { hasSlotOpenNow, isAvailabilityStale, openSlots } from "@/lib/availability"
import type { RentalUnit } from "@/types"

const NOW = Date.parse("2026-12-27T12:00:00+08:00")
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString()

const unit = (patch: Partial<RentalUnit>) =>
  ({ status: "available", pricing: "per-bed", capacity: 4, occupiedBeds: 1, availableFrom: "2026-12-01", ...patch }) as RentalUnit

test("per-bed rooms count free beds, whole units count once", () => {
  expect(openSlots(unit({}))).toBe(3)
  expect(openSlots(unit({ pricing: "per-unit", occupiedBeds: 0 }))).toBe(1)
})

test("full, reserved and under-repair rooms have no open slots", () => {
  expect(openSlots(unit({ occupiedBeds: 4 }))).toBe(0)
  expect(openSlots(unit({ occupiedBeds: 5 }))).toBe(0)
  for (const status of ["occupied", "reserved", "maintenance"] as const) expect(openSlots(unit({ status }))).toBe(0)
})

test("a room that frees up later isn't open now", () => {
  expect(hasSlotOpenNow([unit({ availableFrom: "2026-12-27" })], NOW)).toBe(true)
  expect(hasSlotOpenNow([unit({ availableFrom: "2026-12-28" })], NOW)).toBe(false)
  expect(hasSlotOpenNow([unit({ occupiedBeds: 4 })], NOW)).toBe(false)
  expect(hasSlotOpenNow([], NOW)).toBe(false)
})

test("availability goes stale after 21 days", () => {
  expect(isAvailabilityStale(daysAgo(1), NOW)).toBe(false)
  expect(isAvailabilityStale(daysAgo(21), NOW)).toBe(false)
  expect(isAvailabilityStale(daysAgo(22), NOW)).toBe(true)
})
