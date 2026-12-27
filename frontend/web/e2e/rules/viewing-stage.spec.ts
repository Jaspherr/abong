import { expect, test } from "@playwright/test"
import { manilaDate } from "@/lib/manila-time"
import { isAwaitingReply, isUpcomingViewing, viewingStage } from "@/lib/viewing-stage"
import type { ViewingRequest } from "@/types"

// 27 December 2026, 12:00 noon in Manila.
const NOW = Date.parse("2026-12-27T12:00:00+08:00")

const viewing = (patch: Partial<ViewingRequest>) =>
  ({ status: "pending", date: "2026-12-27", time: "14:00", ...patch }) as ViewingRequest

const CASES = [
  { when: "yesterday", date: "2026-12-26", time: "14:00", past: true },
  { when: "earlier today", date: "2026-12-27", time: "09:00", past: true },
  { when: "later today", date: "2026-12-27", time: "14:00", past: false },
  { when: "tomorrow", date: "2026-12-28", time: "09:00", past: false },
]

for (const { when, date, time, past } of CASES) {
  test(`an unanswered request for ${when} is ${past ? "expired" : "waiting for a reply"}`, () => {
    const v = viewing({ date, time })
    expect(viewingStage(v, "landlord", NOW)).toBe(past ? "expired" : "needs-reply")
    expect(isAwaitingReply(v, NOW)).toBe(!past)
    expect(isUpcomingViewing(v, NOW)).toBe(!past)
  })

  test(`a confirmed viewing for ${when} is ${past ? "asked about" : "upcoming"}`, () => {
    const v = viewing({ date, time, status: "confirmed" })
    expect(viewingStage(v, "renter", NOW)).toBe(past ? "awaiting-outcome" : "upcoming")
    expect(isAwaitingReply(v, NOW)).toBe(false)
    expect(isUpcomingViewing(v, NOW)).toBe(!past)
  })
}

test("each side answers for itself", () => {
  const v = viewing({ date: "2026-12-26", status: "confirmed", outcome: { renter: "happened" } })
  expect(viewingStage(v, "renter", NOW)).toBe("happened")
  expect(viewingStage(v, "landlord", NOW)).toBe("awaiting-outcome")
  expect(viewingStage({ ...v, outcome: { landlord: "missed" } }, "landlord", NOW)).toBe("missed")
})

test("closed viewings keep their status whatever the date", () => {
  for (const status of ["completed", "declined", "cancelled"] as const) {
    expect(viewingStage(viewing({ status, date: "2026-12-28" }), "renter", NOW)).toBe(status)
  }
})

test("today is the Manila date, even when UTC is still on the day before", () => {
  expect(manilaDate(Date.parse("2026-12-27T02:00:00+08:00"))).toBe("2026-12-27")
  expect(manilaDate(Date.parse("2026-12-27T23:30:00+08:00"))).toBe("2026-12-27")
})
