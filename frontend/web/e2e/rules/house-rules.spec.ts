import { expect, test } from "@playwright/test"
import { curfewLabel, matchesCurfew } from "@/lib/house-rules"

test("a listing with no stated curfew never counts as having none", () => {
  expect(matchesCurfew(undefined, "none")).toBe(false)
  expect(matchesCurfew(undefined, "late")).toBe(false)
  expect(curfewLabel(undefined)).toBe("Curfew not stated")
})

test("No curfew matches only landlords who said so", () => {
  expect(matchesCurfew(null, "none")).toBe(true)
  expect(matchesCurfew("11:00 PM", "none")).toBe(false)
})

test("10 PM or later includes 10 PM, later hours, past midnight and no curfew", () => {
  for (const time of ["10:00 PM", "10:30 PM", "11:59 PM", "12:00 AM", "1:00 AM", null]) expect(matchesCurfew(time, "late")).toBe(true)
  for (const time of ["9:59 PM", "9:00 PM", "10:00 AM", "12:00 PM"]) expect(matchesCurfew(time, "late")).toBe(false)
})

test("no filter matches everything", () => {
  for (const curfew of [undefined, null, "9:00 PM"]) expect(matchesCurfew(curfew, undefined)).toBe(true)
})
