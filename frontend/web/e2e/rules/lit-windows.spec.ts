import { expect, test } from "@playwright/test"
import { litWindows } from "@/lib/open-slots"

test("one window lights for each open slot, and never more windows than there are", () => {
  const lit = (open: number, windows: number) => litWindows(open, windows).filter(Boolean).length
  expect([lit(0, 8), lit(3, 8), lit(8, 8), lit(30, 8)]).toEqual([0, 3, 8, 8])
  expect([lit(5, 11), lit(20, 22), lit(1, 1), lit(4, 0)]).toEqual([5, 20, 1, 0])
  expect(litWindows(3, 8)).toHaveLength(8)
  expect(litWindows(3, 8), "the same windows every time").toEqual(litWindows(3, 8))
})
