import type { MapWalk } from "@/components/maps/types"
import { places } from "@/services"
import type { Coordinates, Listing } from "@/types"
import { distanceLine } from "./listing-utils"

export interface WalkStart {
  label: string
  coordinates: Coordinates
}

/** Where a listing's distance is measured from: the renter's own campus or workplace, or else the closest school. */
export function measuredFrom(listing: Listing, mySlug: string | undefined): WalkStart | undefined {
  if (mySlug) return places.anchor(mySlug)
  const school = listing.nearestUniversity?.university
  return school && { label: school.shortName, coordinates: school.coordinates }
}

/** Dotted paths to the listings that are close enough to walk to, with the same minutes as their cards. */
export function walksFrom(start: WalkStart | undefined, listings: readonly Listing[]): MapWalk[] {
  if (!start) return []
  return listings.flatMap((listing) => {
    const minutes = distanceLine(listing)?.walk
    // Right after changing campus, listings can still be measured from the last one.
    const measured = listing.anchorDistance?.label ?? listing.nearestUniversity?.university.shortName
    if (!minutes || measured !== start.label) return []
    return [{ id: listing.id, from: start.coordinates, to: listing.coordinates, minutes }]
  })
}
