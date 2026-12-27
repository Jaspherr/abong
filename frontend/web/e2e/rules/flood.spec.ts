import { expect, test } from "@playwright/test"
import { floodAnswers, matchesFlood, matchesFloor } from "@/lib/flood"

test("street flooding filters keep only what the landlord stated", () => {
  expect(matchesFlood({ street: "never" }, "never")).toBe(true)
  expect(matchesFlood({ street: "ankle" }, "never")).toBe(false)
  expect(matchesFlood({ street: "ankle" }, "ankle")).toBe(true)
  expect(matchesFlood({ street: "never" }, "ankle")).toBe(true)
  expect(matchesFlood({ street: "knee" }, "ankle")).toBe(false)
  // Not stated is never counted as dry.
  expect(matchesFlood(undefined, "never")).toBe(false)
  expect(matchesFlood({}, "ankle")).toBe(false)
  expect(matchesFlood(undefined, undefined)).toBe(true)
})

test("the upstairs filter takes places with at least one room above ground", () => {
  expect(matchesFloor({ floor: "upper" }, true)).toBe(true)
  expect(matchesFloor({ floor: "both" }, true)).toBe(true)
  expect(matchesFloor({ floor: "ground" }, true)).toBe(false)
  expect(matchesFloor(undefined, true)).toBe(false)
  expect(matchesFloor({ floor: "ground" }, undefined)).toBe(true)
})

test("unstated answers say so", () => {
  expect(floodAnswers(undefined)).toEqual({ street: "Not stated", floor: "Not stated" })
  expect(floodAnswers({ street: "never", floor: "both" })).toEqual({ street: "Never floods", floor: "Ground floor and upstairs" })
  expect(floodAnswers({ street: "knee" })).toEqual({ street: "Floods knee-deep or higher", floor: "Not stated" })
})
