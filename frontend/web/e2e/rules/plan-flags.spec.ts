import { expect, test } from "@playwright/test"
import { placeFlags, type Box, type FlagBox, type PlanPoint } from "@/features/landing/campus/plan-flags"

const AREA = { width: 800, height: 500 }

const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
const clashes = (boxes: FlagBox[]) => boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => overlap(a, b)))
const inside = (box: FlagBox) => box.x >= 0 && box.y >= 0 && box.x + box.width <= AREA.width && box.y + box.height <= AREA.height

const point = (id: string, x: number, y: number, width = 80): PlanPoint => ({ id, x, y, width, height: 34 })

test.describe("price flags on the street plan", () => {
  test("a flag on its own sits just above its spot, in the middle", () => {
    const [flag] = placeFlags([point("a", 400, 250)], AREA)
    expect(flag.x + flag.width / 2).toBe(400)
    expect(flag.y + flag.height).toBeLessThan(250)
    expect(250 - (flag.y + flag.height)).toBeLessThanOrEqual(16)
  })

  test("places close together never cover each other's price", () => {
    const crowd = Array.from({ length: 9 }, (_, i) => point(`p${i}`, 390 + (i % 3) * 12, 240 + Math.floor(i / 3) * 10))
    const flags = placeFlags(crowd, AREA)
    expect(flags).toHaveLength(9)
    expect(clashes(flags)).toEqual([])
  })

  test("a flag keeps off the school's name", () => {
    const school = { x: 340, y: 200, width: 120, height: 30 }
    const flags = placeFlags([point("a", 400, 240), point("b", 410, 236)], AREA, [school])
    for (const flag of flags) expect(overlap(flag, school)).toBe(false)
  })

  test("a spot at the edge still has its whole flag on the plan", () => {
    const flags = placeFlags([point("left", 4, 250), point("top", 400, 3), point("corner", 797, 497)], AREA)
    for (const flag of flags) expect(inside(flag)).toBe(true)
    expect(clashes(flags)).toEqual([])
  })

  test("the first place gets the best position, and each flag keeps its place's id", () => {
    const flags = placeFlags([point("best", 400, 250), point("other", 402, 251)], AREA)
    expect(flags.map((flag) => flag.id)).toEqual(["best", "other"])
    expect(flags[0].x + flags[0].width / 2).toBe(400)
  })

  test("a phone-sized plan full of places still has no overlaps", () => {
    const small = { width: 340, height: 420 }
    const crowd = Array.from({ length: 12 }, (_, i) => point(`p${i}`, 150 + ((i * 37) % 60), 180 + ((i * 53) % 70), 74))
    const flags = placeFlags(crowd, small)
    expect(clashes(flags)).toEqual([])
    for (const flag of flags) {
      expect(flag.x).toBeGreaterThanOrEqual(0)
      expect(flag.x + flag.width).toBeLessThanOrEqual(small.width)
    }
  })
})
