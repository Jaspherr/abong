import { isAvailabilityStale } from "@/lib/availability"
import type { Listing } from "@/types"

const MAX_QUESTIONS = 4

/** Questions worth asking about a listing: only the ones it doesn't already answer. */
export function questionsToAsk(
  listing: Pick<Listing, "units" | "terms" | "rules" | "flood" | "availabilityConfirmedAt">,
  unitId?: string,
  now = Date.now(),
): string[] {
  const { units, terms, rules, flood } = listing
  const unit = units.length === 1 ? units[0] : units.find((u) => u.id === unitId)
  const missing: Array<[boolean, string]> = [
    [isAvailabilityStale(listing.availabilityConfirmedAt, now), "Is this still available?"],
    [!terms.utilitiesIncluded, "About how much are the utility bills each month?"],
    [rules.curfew === undefined, "Is there a curfew?"],
    [!flood?.street, "Does the street flood in the rainy season?"],
    [!flood?.floor, "Which floor is the room on?"],
    [unit !== undefined && !unit.floorAreaSqm, "How big is the room?"],
  ]
  return missing.flatMap(([ask, question]) => (ask ? [question] : [])).slice(0, MAX_QUESTIONS)
}
