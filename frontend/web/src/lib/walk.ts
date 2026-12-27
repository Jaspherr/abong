import type { Coordinates } from "@/types"
import { haversineKm } from "./geo"

/** Minutes between the marks along a walk. */
const TICK_MINUTES = 5

export interface Walk {
  from: Coordinates
  to: Coordinates
  /** The estimated time as it's shown in words, so the marks always agree with it. */
  minutes: number
  /** Radius of the circle around a hidden address. The path ends at its edge, not at a point inside. */
  stopShortM?: number
}

/** The line drawn for a walk, or null when there's nothing to draw. It's straight: an estimate, not a route. */
export function walkPath({ from, to, minutes, stopShortM = 0 }: Walk) {
  const metres = haversineKm(from, to) * 1000
  if (metres <= stopShortM) return null
  const along = (share: number): Coordinates => ({
    lat: from.lat + (to.lat - from.lat) * share,
    lng: from.lng + (to.lng - from.lng) * share,
  })
  const drawn = 1 - stopShortM / metres
  const ticks: { minutes: number; at: Coordinates }[] = []
  for (let at = TICK_MINUTES; at < minutes && at / minutes < drawn; at += TICK_MINUTES) ticks.push({ minutes: at, at: along(at / minutes) })
  return { end: stopShortM ? along(drawn) : to, ticks }
}
