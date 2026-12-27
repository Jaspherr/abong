import { expect, test } from "@playwright/test"
import { municipalities, otherTowns } from "@/data/locations"
import { PROVINCE, dotSize, raisedBy } from "@/features/discovery/province-outline"

/** Whether a point is inside the outline, by counting the edges a line from it crosses. */
function inside(lat: number, lng: number) {
  let within = false
  PROVINCE.forEach(([aLat, aLng], i) => {
    const [bLat, bLng] = PROVINCE[(i + 1) % PROVINCE.length]
    if (aLat > lat !== bLat > lat && lng < ((bLng - aLng) * (lat - aLat)) / (bLat - aLat) + aLng) within = !within
  })
  return within
}

test("every town in the province is inside its outline", () => {
  const outside = [...municipalities, ...otherTowns].filter(({ coordinates: { lat, lng } }) => !inside(lat, lng)).map((town) => town.name)
  expect(outside).toEqual([])
})

test("the gulf, the sea and the neighbouring provinces are outside it", () => {
  for (const [name, lat, lng] of [
    ["Lingayen Gulf", 16.2, 120.2],
    ["the open sea to the west", 16, 119.7],
    ["Baguio", 16.41, 120.59],
    ["Tarlac City", 15.48, 120.59],
    ["Santa Cruz, Zambales", 15.76, 119.91],
    ["Camiling, Tarlac", 15.69, 120.41],
    ["Rosario, La Union", 16.23, 120.49],
    ["Cuyapo, Nueva Ecija", 15.78, 120.66],
  ] as const) {
    expect(inside(lat, lng), name).toBe(false)
  }
})

test("a town's dot grows with its open slots", () => {
  expect(dotSize(0, 20)).toBe(10)
  expect(dotSize(20, 20)).toBe(26)
  expect(dotSize(5, 20)).toBeGreaterThan(dotSize(1, 20))
  // Nothing open anywhere.
  expect(dotSize(0, 0)).toBe(10)
})

test("a town stands higher with more open slots, and flat with none", () => {
  expect(raisedBy(0, 20)).toBe(0)
  expect(raisedBy(0, 0)).toBe(0)
  expect(raisedBy(20, 20)).toBe(12)
  expect(raisedBy(5, 20)).toBeGreaterThan(raisedBy(1, 20))
  // One open slot still shows.
  expect(raisedBy(1, 60)).toBeGreaterThanOrEqual(3)
})
