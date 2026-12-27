import { expect, test } from "@playwright/test"
import { approximatePoint, haversineKm } from "@/lib/geo"
import { shiftDates, staleDemoDays } from "@/services/mock/demo-dates"

test("moves every date by whole days and leaves other text alone", () => {
  const before = { date: "2026-11-26", at: "2026-11-24T03:15:00.000Z", list: [{ on: "2026-12-31" }], body: "See you 2026-11-26 po", n: 4, none: null }
  expect(shiftDates(before, 33)).toEqual({
    date: "2026-12-29",
    at: "2026-12-27T03:15:00.000Z",
    list: [{ on: "2027-02-02" }],
    body: "See you 2026-11-26 po",
    n: 4,
    none: null,
  })
})

test("a saved demo is refreshed only after a week", () => {
  const seeded = "2026-11-24T03:15:00.000Z"
  expect(staleDemoDays(seeded, "2026-11-30T03:15:00.000Z")).toBe(0)
  expect(staleDemoDays(seeded, "2026-12-01T03:15:00.000Z")).toBe(7)
  expect(staleDemoDays(seeded, "2026-12-27T09:00:00.000Z")).toBe(33)
  expect(staleDemoDays(undefined, "2026-12-27T09:00:00.000Z")).toBe(0)
})

test("the public point is stable, off the real spot, and inside the 300 m circle", () => {
  const real = { lat: 16.0433, lng: 120.3333 }
  for (const id of ["santos-boarding-house", "bautista-apartments", "a", "b", "c"]) {
    const shown = approximatePoint(real, id)
    expect(approximatePoint(real, id)).toEqual(shown)
    const metres = haversineKm(real, shown) * 1000
    expect(metres).toBeGreaterThan(80)
    expect(metres).toBeLessThan(300)
  }
})
