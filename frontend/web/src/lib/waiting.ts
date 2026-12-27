import { pluralize } from "./format"

const HOUR_MS = 3_600_000

/** How long the team gives itself to answer anything in a review queue. */
export const REVIEW_TARGET_HOURS = 48

/** How long something has been in a queue, and whether that is past the target. */
export function waitingFor(since: string, now = Date.now()) {
  const hours = Math.max(0, (now - Date.parse(since)) / HOUR_MS)
  const label =
    hours < 1 ? "Waiting under an hour" : hours < 24 ? `Waiting ${pluralize(Math.floor(hours), "hour")}` : `Waiting ${pluralize(Math.floor(hours / 24), "day")}`
  return { label, overdue: hours > REVIEW_TARGET_HOURS }
}

export const oldestFirst = <T>(items: readonly T[], since: (item: T) => string): T[] =>
  [...items].sort((a, b) => Date.parse(since(a)) - Date.parse(since(b)))
