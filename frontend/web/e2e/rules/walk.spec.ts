import { expect, test } from "@playwright/test"
import { haversineKm } from "@/lib/geo"
import { walkPath } from "@/lib/walk"

const campus = { lat: 16.0461, lng: 120.3421 }
const place = { lat: 16.0433, lng: 120.3333 }

const share = (point: { lat: number; lng: number }) => (point.lat - campus.lat) / (place.lat - campus.lat)

test("a walk is marked every five minutes, in step with the time it's said to take", () => {
  const path = walkPath({ from: campus, to: place, minutes: 12 })!
  expect(path.ticks.map((tick) => tick.minutes)).toEqual([5, 10])
  expect(share(path.ticks[0].at)).toBeCloseTo(5 / 12)
  expect(share(path.ticks[1].at)).toBeCloseTo(10 / 12)
  expect(path.end).toEqual(place)
})

test("the end of a walk isn't marked twice, and a short one has no marks", () => {
  expect(walkPath({ from: campus, to: place, minutes: 10 })!.ticks.map((tick) => tick.minutes)).toEqual([5])
  expect(walkPath({ from: campus, to: place, minutes: 5 })!.ticks).toEqual([])
  expect(walkPath({ from: campus, to: place, minutes: 3 })!.ticks).toEqual([])
})

test("a walk to a hidden address stops at the edge of its circle", () => {
  const path = walkPath({ from: campus, to: place, minutes: 16, stopShortM: 300 })!
  expect(haversineKm(path.end, place) * 1000).toBeCloseTo(300, -1)
  // The whole way is about 990 m, so the mark at 15 minutes would be inside the circle.
  expect(path.ticks.map((tick) => tick.minutes)).toEqual([5, 10])
})

test("a campus inside the circle has no path to draw", () => {
  expect(walkPath({ from: campus, to: { lat: campus.lat + 0.001, lng: campus.lng }, minutes: 3, stopShortM: 300 })).toBeNull()
  expect(walkPath({ from: campus, to: campus, minutes: 1 })).toBeNull()
})
