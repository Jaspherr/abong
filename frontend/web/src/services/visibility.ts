import { approximatePoint, estimateWalkMinutes, haversineKm, roughKm } from "@/lib/geo"
import type { Coordinates, Property } from "@/types"
import { db } from "./mock/db"
import { sessionUser } from "./mock/session"

/**
 * Worked out from the account rather than stored on the listing, so reactivating
 * a landlord brings their listings back exactly as they were.
 */
export function isLandlordVisible(property: Property) {
  const profile = db.landlordProfiles.find((l) => l.id === property.landlordId)
  const status = db.users.find((u) => u.id === profile?.userId)?.status
  return status !== "suspended" && status !== "deactivated"
}

/** Whether renters can find this property. */
export const isPublic = (property: Property) => property.status === "active" && isLandlordVisible(property)

/**
 * Who may see a listing's street and exact point: its landlord, admins, and renters whose
 * viewing or stay there was confirmed.
 *
 * This is presentation only. The full address is already in the browser's copy of the demo data,
 * so anyone can read it. Real protection needs the server to leave it out of the response.
 */
export function canSeeExactLocation(property: Property) {
  const user = sessionUser()
  if (!user) return false
  if (user.role === "admin") return true
  if (user.role === "landlord") return db.landlordProfiles.some((l) => l.id === property.landlordId && l.userId === user.id)
  return (
    db.viewings.some((v) => v.renterId === user.id && v.listingId === property.id && (v.status === "confirmed" || v.status === "completed")) ||
    db.rentals.some((r) => r.renterId === user.id && r.listingId === property.id && r.status === "confirmed")
  )
}

/** Where this viewer is shown the property: its real point, or the shifted one the circle on the map is drawn around. */
export const shownPoint = (property: Property): Coordinates =>
  canSeeExactLocation(property) ? property.coordinates : approximatePoint(property.coordinates, property.id)

/**
 * How far a place is from the property. Without the exact address it's measured from the shifted point
 * and rounded, so comparing distances from several schools can't narrow the address down.
 */
export function shownDistance(property: Property, to: Coordinates) {
  const km = haversineKm(shownPoint(property), to)
  const exact = canSeeExactLocation(property)
  const distanceKm = exact ? km : roughKm(km)
  // "Under 500 m" is taken as half of that for the walk.
  return { distanceKm, walkMinutes: estimateWalkMinutes(exact ? km : Math.max(distanceKm, 0.25)) }
}
