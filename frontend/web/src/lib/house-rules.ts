import type { CurfewFilter, HouseRules } from "@/types"

const TEN_PM = 22 * 60
/** Gate times up to this hour belong to the night before: a 1 AM curfew is later than 10 PM. */
const MORNING = 5 * 60

function minutesOf(time: string) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(time.trim())
  if (!match) return null
  return ((Number(match[1]) % 12) + (match[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(match[2])
}

/** A curfew the landlord never stated matches neither option: silence isn't "no curfew". */
export function matchesCurfew(curfew: HouseRules["curfew"], filter: CurfewFilter | undefined) {
  if (!filter) return true
  if (curfew === undefined) return false
  if (curfew === null) return true
  if (filter === "none") return false
  const minutes = minutesOf(curfew)
  return minutes !== null && (minutes >= TEN_PM || minutes < MORNING)
}

export function curfewLabel(curfew: HouseRules["curfew"]) {
  if (curfew === undefined) return "Curfew not stated"
  return curfew ? `Curfew at ${curfew}` : "No curfew"
}
