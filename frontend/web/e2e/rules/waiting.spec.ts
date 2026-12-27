import { expect, test } from "@playwright/test"
import { oldestFirst, waitingFor } from "@/lib/waiting"

const NOW = Date.parse("2026-12-27T12:00:00+08:00")
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString()

test("says how long something has waited, in the largest whole unit", () => {
  expect(waitingFor(hoursAgo(0.4), NOW).label).toBe("Waiting under an hour")
  expect(waitingFor(hoursAgo(1), NOW).label).toBe("Waiting 1 hour")
  expect(waitingFor(hoursAgo(20), NOW).label).toBe("Waiting 20 hours")
  expect(waitingFor(hoursAgo(26), NOW).label).toBe("Waiting 1 day")
  expect(waitingFor(hoursAgo(72), NOW).label).toBe("Waiting 3 days")
})

test("is past target only after 48 hours", () => {
  expect(waitingFor(hoursAgo(47.9), NOW).overdue).toBe(false)
  expect(waitingFor(hoursAgo(48), NOW).overdue).toBe(false)
  expect(waitingFor(hoursAgo(48.1), NOW).overdue).toBe(true)
})

test("the longest wait comes first, without changing the list it was given", () => {
  const items = [{ at: hoursAgo(5) }, { at: hoursAgo(80) }, { at: hoursAgo(30) }]
  expect(oldestFirst(items, (i) => i.at)).toEqual([items[1], items[2], items[0]])
  expect(items[0].at).toBe(hoursAgo(5))
})
