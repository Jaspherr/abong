import { expect, test } from "@playwright/test"
import { howItShows } from "../../src/features/landing/landlords/how-it-shows"

const theirs = 3000

test("a room at or under a renter's rent gets a large card", () => {
  expect(howItShows({ rent: 2500, beds: 3, theirs })).toEqual({ shown: "large", note: "₱500 under their rent", fits: true, why: "" })
  expect(howItShows({ rent: 3000, beds: 1, theirs })).toEqual({ shown: "large", note: "Right on their rent", fits: true, why: "" })
})

test("a little over gets a smaller card, and a quarter over drops to a line", () => {
  expect(howItShows({ rent: 3100, beds: 1, theirs })).toMatchObject({ shown: "medium", note: "₱100 over their rent", fits: false })
  expect(howItShows({ rent: 3700, beds: 1, theirs }).shown).toBe("medium")
  expect(howItShows({ rent: 3750, beds: 1, theirs })).toMatchObject({ shown: "line", note: "₱750 over their rent" })
})

test("a full room is a line however low its rent is", () => {
  expect(howItShows({ rent: 1500, beds: 0, theirs })).toMatchObject({ shown: "line", note: "Full right now", fits: false })
  expect(howItShows({ rent: 1500, beds: 0, theirs }).why).toContain("No open bed")
})
