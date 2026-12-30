import type { Coordinates } from "@/types"

const EARTH_RADIUS_KM = 6371

/** How far a place can be and still count as "near" a school or landmark. */
export const NEAR_RADIUS_KM = 5

/** Close enough to walk. Beyond this, a walking time isn't shown. */
export const WALKABLE_KM = 1.5

/** Great-circle distance in kilometres. */
export function haversineKm(a: Coordinates, b: Coordinates) {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))
}

/** Radius of the circle shown instead of a pin until a viewing is confirmed. */
export const APPROXIMATE_RADIUS_M = 300

const METRES_PER_DEGREE = 111_320

/**
 * A point 100 to 250 m from the real one, always the same for a given id, so the circle drawn
 * around it holds the real place without being centred on it.
 */
export function approximatePoint(point: Coordinates, id: string): Coordinates {
  let hash = 2166136261
  for (const ch of id) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0
  const angle = ((hash % 360) * Math.PI) / 180
  const metres = 100 + ((hash >>> 9) % 151)
  return {
    lat: point.lat + (metres * Math.cos(angle)) / METRES_PER_DEGREE,
    lng: point.lng + (metres * Math.sin(angle)) / (METRES_PER_DEGREE * Math.cos((point.lat * Math.PI) / 180)),
  }
}

/** Distances to a place whose address is hidden come in steps of this many kilometres. */
const ROUGH_STEP_KM = 0.5

/** To the nearest half kilometre. 0 means less than 500 m. */
export const roughKm = (km: number) => Math.round(km / ROUGH_STEP_KM) * ROUGH_STEP_KM

const WALKING_KM_PER_HOUR = 4.8
/** Real streets bend, so a walk is longer than the straight line. */
const DETOUR = 1.3

/**
 * Rough walking estimate from straight-line distance.
 * The UI labels this as an estimate — it is not routed travel time.
 */
export function estimateWalkMinutes(distanceKm: number) {
  return Math.max(1, Math.round(((distanceKm * DETOUR) / WALKING_KM_PER_HOUR) * 60))
}

/** The same estimate the other way round: how far, in a straight line, a walk of so many minutes gets. */
export const walkReachKm = (minutes: number) => ((minutes / 60) * WALKING_KM_PER_HOUR) / DETOUR
