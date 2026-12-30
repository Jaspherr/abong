import { expect, test } from "@playwright/test"
import { formatRoughDistance } from "@/lib/format"
import { approximatePoint, estimateWalkMinutes, haversineKm, roughKm, walkReachKm } from "@/lib/geo"

const place = { lat: 16.0433, lng: 120.3333 }
const school = { lat: 16.0461, lng: 120.3421 }

test("a place whose address is hidden is measured to the nearest half kilometre", () => {
  expect([0.1, 0.24, 0.26, 0.74, 0.76, 1.2, 1.3, 4.9].map(roughKm)).toEqual([0, 0, 0.5, 0.5, 1, 1, 1.5, 5])
})

test("the rounded distance says it's rounded", () => {
  expect([0, 0.5, 1, 2.5, 12].map(formatRoughDistance)).toEqual(["Under 500 m", "About 500 m", "About 1 km", "About 2.5 km", "About 12 km"])
})

test("walking time comes from the rounded distance, so it can't give the real one away", () => {
  const minutes = (km: number) => estimateWalkMinutes(roughKm(km))
  expect(minutes(0.3)).toBe(minutes(0.7))
  expect(minutes(0.05)).toBe(minutes(0.2))
})

test("distances from several schools lead to the shifted point, not the real one", () => {
  const shown = approximatePoint(place, "santos-boarding-house")
  expect(haversineKm(shown, place)).toBeGreaterThan(0.09)
  expect(haversineKm(shown, school)).not.toBeCloseTo(haversineKm(place, school), 2)
})

test("the reach of a walk is the walking estimate the other way round", () => {
  expect(Math.round(walkReachKm(5) * 1000)).toBe(308)
  for (const minutes of [1, 5, 12, 30]) expect(estimateWalkMinutes(walkReachKm(minutes))).toBe(minutes)
})
