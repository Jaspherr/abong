import type { RentalUnit, SlotCounts } from "@/types"
import { daysSince } from "./format"
import { manilaDate } from "./manila-time"

/** Beds free in a per-bed room, or 1 for a whole unit. Rooms that aren't available have none. */
export function openSlots(unit: Pick<RentalUnit, "status" | "pricing" | "capacity" | "occupiedBeds">) {
  if (unit.status !== "available") return 0
  return unit.pricing === "per-bed" ? Math.max(0, unit.capacity - unit.occupiedBeds) : 1
}

/** Whether someone could move in today, as opposed to when a room frees up later. */
export const hasSlotOpenNow = (units: RentalUnit[], now = Date.now()) =>
  units.some((unit) => openSlots(unit) > 0 && unit.availableFrom.slice(0, 10) <= manilaDate(now))

/** The one count of open and taken slots, so a card, a listing and the landlord's pages can't disagree. */
export function slotCounts(units: RentalUnit[], now = Date.now()): SlotCounts {
  const today = manilaDate(now)
  const counts: SlotCounts = { open: 0, soon: 0, taken: 0, total: 0 }
  for (const unit of units) {
    const total = unit.pricing === "per-bed" ? unit.capacity : 1
    const free = openSlots(unit)
    counts.total += total
    if (unit.availableFrom.slice(0, 10) <= today) counts.open += free
    else counts.soon += free
    if (unit.status === "occupied") counts.taken += total
    else if (unit.pricing === "per-bed") counts.taken += Math.min(unit.occupiedBeds, total)
  }
  return counts
}

export type BedState = "open" | "later" | "taken"

/** Every slot of a room as a bed, taken ones first. A whole unit is let as one, so it's one bed. */
export function bedStates(unit: RentalUnit, now = Date.now()): BedState[] {
  const { open, taken, total } = slotCounts([unit], now)
  return Array.from({ length: total }, (_, index) => (index < taken ? "taken" : index < taken + open ? "open" : "later"))
}

const STALE_AFTER_DAYS = 21

/** Availability confirmed longer ago than this is treated as stale everywhere. */
export const isAvailabilityStale = (confirmedAt: string, now = Date.now()) => daysSince(confirmedAt, now) > STALE_AFTER_DAYS
