import type { ViewingRequest, ViewingSide, ViewingStage } from "@/types"
import { manilaMoment } from "./manila-time"

/**
 * Where a viewing stands, from its status and its time together. Every list, count and badge
 * uses these, so a visit that has passed can't be "upcoming" in one place and not another.
 */

type Schedule = Pick<ViewingRequest, "status" | "date" | "time" | "outcome">

export const hasViewingPassed = (v: Pick<ViewingRequest, "date" | "time">, now = Date.now()) => manilaMoment(v.date, v.time) <= now

/** A request the landlord can still answer. */
export const isAwaitingReply = (v: Schedule, now = Date.now()) => v.status === "pending" && !hasViewingPassed(v, now)

/** Requested or confirmed, and still ahead. */
export const isUpcomingViewing = (v: Schedule, now = Date.now()) =>
  (v.status === "pending" || v.status === "confirmed") && !hasViewingPassed(v, now)

/** The stage as one side sees it: each answers "did it happen?" for themselves. */
export function viewingStage(v: Schedule, side: ViewingSide, now = Date.now()): ViewingStage {
  const passed = hasViewingPassed(v, now)
  if (v.status === "pending") return passed ? "expired" : "needs-reply"
  if (v.status === "confirmed") return passed ? (v.outcome?.[side] ?? "awaiting-outcome") : "upcoming"
  return v.status
}
