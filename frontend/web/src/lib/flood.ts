import { FLOOR_LEVELS, STREET_FLOODING } from "@/constants/listing"
import type { FloodFacts, FloodFilter } from "@/types"

/** A place whose landlord hasn't said never passes: not stated isn't the same as dry. */
export function matchesFlood(flood: FloodFacts | undefined, filter: FloodFilter | undefined) {
  if (!filter) return true
  return flood?.street === "never" || (filter === "ankle" && flood?.street === "ankle")
}

export function matchesFloor(flood: FloodFacts | undefined, upstairsOnly: boolean | undefined) {
  return !upstairsOnly || flood?.floor === "upper" || flood?.floor === "both"
}

const NOT_STATED = "Not stated"

export const floodAnswers = (flood: FloodFacts | undefined) => ({
  street: flood?.street ? STREET_FLOODING[flood.street] : NOT_STATED,
  floor: flood?.floor ? FLOOR_LEVELS[flood.floor] : NOT_STATED,
})
