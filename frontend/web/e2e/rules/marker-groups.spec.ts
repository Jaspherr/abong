import { expect, test } from "@playwright/test"
import { clearOfPlaces, groupMarkers } from "@/components/maps/group-markers"

const at = (id: string, x: number, y: number, price = 2500) => ({ id, x, y, price })

test("markers that don't touch stay on their own", () => {
  const groups = groupMarkers([at("a", 0, 0), at("b", 200, 0), at("c", 0, 100)])
  expect(groups.map((g) => g.ids)).toEqual([["a"], ["b"], ["c"]])
})

test("overlapping markers become one, at the lowest price", () => {
  const [group, ...rest] = groupMarkers([at("a", 0, 0, 4000), at("b", 20, 8, 2500), at("c", 34, -6, 9000)])
  expect(rest).toEqual([])
  expect(group.ids).toEqual(["a", "b", "c"])
  expect(group.lowestPrice).toBe(2500)
})

test("nothing is left overlapping, even where groups meet", () => {
  // A line of markers, each touching the next.
  const markers = Array.from({ length: 12 }, (_, i) => at(`m${i}`, i * 45, 0))
  const groups = groupMarkers(markers)
  for (const [i, a] of groups.entries()) {
    for (const b of groups.slice(i + 1)) {
      const width = (a.ids.length > 1 ? 124 : 60) / 2 + (b.ids.length > 1 ? 124 : 60) / 2
      expect(Math.abs(a.x - b.x) >= width || Math.abs(a.y - b.y) >= 28).toBe(true)
    }
  }
  expect(groups.flatMap((g) => g.ids).sort()).toEqual(markers.map((m) => m.id).sort())
})

test("an empty map has no groups", () => {
  expect(groupMarkers([])).toEqual([])
})

test("a label moves off a school it covers, by the shorter way", () => {
  const [above] = clearOfPlaces(groupMarkers([at("a", 100, 104)]), [{ x: 100, y: 100 }])
  expect(above.y).toBeLessThan(91)
  const [below] = clearOfPlaces(groupMarkers([at("a", 100, 128)]), [{ x: 100, y: 100 }])
  expect(below.y - 30).toBeGreaterThan(109)
})

test("a label stays put when it covers nothing, or when moving would cover another label", () => {
  const free = groupMarkers([at("a", 100, 100)])
  expect(clearOfPlaces(free, [{ x: 300, y: 100 }])).toEqual(free)
  const boxedIn = groupMarkers([at("a", 100, 100), at("b", 100, 60), at("c", 100, 140)])
  expect(clearOfPlaces(boxedIn, [{ x: 100, y: 90 }])).toEqual(boxedIn)
})
