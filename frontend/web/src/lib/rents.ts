import type { PricingBasis, RentalUnit } from "@/types"
import { openSlots } from "./availability"

/** Below this many places, a middle figure says more about one landlord than about the area. */
const MIN_PLACES = 3

/** A place's lowest rent charged one way (per person or per whole unit), from open rooms first. Null when it has none. */
export function cheapestRent(units: RentalUnit[], basis: PricingBasis) {
  const priced = units.filter((unit) => unit.pricing === basis)
  const open = priced.filter((unit) => openSlots(unit) > 0)
  const rents = (open.length ? open : priced).map((unit) => unit.monthlyRent)
  return rents.length ? Math.min(...rents) : null
}

/** The middle rent across places, for one way of charging. Null when there are too few places to say. */
export function typicalRent(places: Array<{ units: RentalUnit[] }>, basis: PricingBasis) {
  const rents = places
    .map((place) => cheapestRent(place.units, basis))
    .filter((rent) => rent !== null)
    .sort((a, b) => a - b)
  if (rents.length < MIN_PLACES) return null
  const middle = Math.floor(rents.length / 2)
  return rents.length % 2 ? rents[middle] : Math.round((rents[middle - 1] + rents[middle]) / 2)
}
