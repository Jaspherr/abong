import { AMENITIES, PROPERTY_TYPES, UNIT_STATUSES } from "@/constants/listing"
import type { Tone } from "@/constants/status"
import { openSlots, slotCounts } from "@/lib/availability"
import { coverPhoto } from "@/lib/cover"
import { formatDate, formatDistance, formatRoughDistance, pluralize } from "@/lib/format"
import { places } from "@/services"
import type { AmenityId, Listing, PricingBasis, Property, PropertyType, RentalUnit } from "@/types"

export const priceUnit = (basis: PricingBasis) => (basis === "per-bed" ? "/ person" : "/ month")

export const priceUnitLong = (basis: PricingBasis) => (basis === "per-bed" ? "per person, monthly" : "per month")

export function locationLabel(listing: Pick<Listing, "address">) {
  return places.municipalityName(listing.address.municipalityId)
}

export function fullAddress(listing: Pick<Listing, "address">) {
  const { street, barangay } = listing.address
  return [street, `Brgy. ${barangay}`, locationLabel(listing), "Pangasinan"].filter(Boolean).join(", ")
}

export function typeLabel(listing: Pick<Listing, "type">) {
  return PROPERTY_TYPES[listing.type].label
}

/** Amenities worth showing on a card, including unit-level facts like private CR or aircon. */
export function amenityPreview(listing: Listing, limit = 3): AmenityId[] {
  const derived = new Set<AmenityId>(listing.amenities)
  if (listing.units.some((u) => u.aircon)) derived.add("aircon")
  if (listing.units.some((u) => u.privateCr)) derived.add("private-cr")
  if (listing.terms.utilitiesIncluded) derived.add("utilities-included")
  const priority: AmenityId[] = ["wifi", "aircon", "private-cr", "utilities-included", "kitchen", "parking", "laundry", "furnished", "pets"]
  return priority.filter((a) => derived.has(a)).slice(0, limit)
}

export const amenityShort = (id: AmenityId) => AMENITIES[id].short

const SELF_CONTAINED = new Set<PropertyType>(["apartment", "studio", "condominium"])

/** What one open slot is called: a "slot" wherever beds are rented one by one, or the kind of unit. */
export function slotNoun({ units, type }: Pick<Listing, "units" | "type">) {
  if (units.some((unit) => unit.pricing === "per-bed")) return "slot"
  if (type === "house") return "house"
  return SELF_CONTAINED.has(type) ? "unit" : "room"
}

/** "3 of 8 slots open", worded the same for renters and landlords. */
export function slotsLine(property: Pick<Property, "units" | "type">) {
  const { open, total } = slotCounts(property.units)
  return `${open} of ${pluralize(total, slotNoun(property))} open`
}

export function availabilitySummary(listing: Pick<Listing, "units" | "type" | "slots">): { text: string; tone: "open" | "soon" | "full" } {
  const { open, soon, taken, total } = listing.slots
  if (open > 0) return { text: total === 1 ? "Available now" : `${pluralize(open, slotNoun(listing))} open`, tone: "open" }
  if (soon > 0) {
    const [first] = listing.units.filter((unit) => openSlots(unit) > 0).map((unit) => unit.availableFrom).sort()
    return { text: `Available ${formatDate(first, "MMM d")}`, tone: "soon" }
  }
  return { text: taken < total ? "Nothing open" : "Fully occupied", tone: "full" }
}

/** What one room has open, worded the same in the room list and the bed diagram. */
export function unitStatus(unit: RentalUnit): { tone: Tone; text: string } {
  const { open, soon, total } = slotCounts([unit])
  if (open > 0) return { tone: "success", text: unit.pricing === "per-bed" ? `${open} of ${total} beds open` : "Available" }
  if (soon > 0) return { tone: "info", text: `From ${formatDate(unit.availableFrom, "MMM d")}` }
  return { tone: "neutral", text: unit.status === "available" ? "Full" : UNIT_STATUSES[unit.status] }
}

/** Gold marks an open slot and nothing else. The words carry the meaning, so colour is never the only sign. */
export const AVAILABILITY_TONE = {
  open: { text: "text-foreground", dot: "bg-mango" },
  soon: { text: "text-muted-foreground", dot: "border border-muted-foreground" },
  full: { text: "text-muted-foreground", dot: "bg-muted-foreground" },
} as const

const WALKABLE_KM = 1.5

/** A distance as this viewer may see it: rounded until the exact address is shown to them. */
export const distanceText = (km: number, exact: boolean) => (exact ? formatDistance(km) : formatRoughDistance(km))

export function distanceLine(listing: Pick<Listing, "anchorDistance" | "nearestUniversity" | "exactLocation">) {
  const nearest = listing.nearestUniversity
  const from = listing.anchorDistance ?? (nearest && { ...nearest, label: nearest.university.shortName })
  if (!from) return null
  return { text: `${distanceText(from.distanceKm, listing.exactLocation)} from ${from.label}`, walk: from.distanceKm <= WALKABLE_KM ? from.walkMinutes : null }
}

/** Places most renters here look for first: rooms, bedspaces, boarding houses and dorms. */
const STUDENT_TYPES = new Set<Listing["type"]>(["boarding-house", "bedspace", "dormitory", "room"])

export function studentTypesFirst<T extends Pick<Listing, "type">>(listings: readonly T[]): T[] {
  return [...listings].sort((a, b) => Number(STUDENT_TYPES.has(b.type)) - Number(STUDENT_TYPES.has(a.type)))
}

/** Splits featured places for the home page, so the hero and the section below it never repeat a listing. */
export function splitFeaturedListings(listings: readonly Listing[]) {
  const sorted = studentTypesFirst(listings)
  // The hero has room for photos, so places that have one go first.
  const hero = [...sorted.filter(coverPhoto), ...sorted.filter((listing) => !coverPhoto(listing))].slice(0, 2)
  return { hero, rest: sorted.filter((listing) => !hero.includes(listing)) }
}
