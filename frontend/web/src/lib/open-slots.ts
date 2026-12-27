import type { PricingBasis, Property, PropertyType } from "@/types"
import { slotCounts } from "./availability"
import { formatPeso, pluralize } from "./format"

export interface TypeOpenings {
  /** Slots someone could move into today. */
  open: number
  /** Places with at least one of them. */
  places: number
  /** The lowest rent among the open ones, and how it's charged. */
  priceFrom: number | null
  basis: PricingBasis | null
  /** Whether any of them is a bed in a shared room. */
  perBed: boolean
}

const TYPES: Record<PropertyType, { one: string; many: string; /** Let bed by bed, so the building is what gets counted. */ shared?: true }> = {
  "boarding-house": { one: "boarding house", many: "boarding houses", shared: true },
  dormitory: { one: "dormitory", many: "dormitories", shared: true },
  bedspace: { one: "slot", many: "slots" },
  room: { one: "room", many: "rooms" },
  studio: { one: "studio unit", many: "studio units" },
  apartment: { one: "apartment", many: "apartments" },
  condominium: { one: "condo unit", many: "condo units" },
  house: { one: "house", many: "houses" },
}

/** What's open today for each property type. */
export function openByType(properties: Array<Pick<Property, "type" | "units">>, now = Date.now()): Record<PropertyType, TypeOpenings> {
  const result = {} as Record<PropertyType, TypeOpenings>
  for (const type of Object.keys(TYPES) as PropertyType[]) {
    const summary: TypeOpenings = { open: 0, places: 0, priceFrom: null, basis: null, perBed: false }
    for (const property of properties) {
      if (property.type !== type) continue
      const { open } = slotCounts(property.units, now)
      if (!open) continue
      summary.open += open
      summary.places += 1
      for (const unit of property.units) {
        if (!slotCounts([unit], now).open) continue
        if (unit.pricing === "per-bed") summary.perBed = true
        if (summary.priceFrom !== null && summary.priceFrom <= unit.monthlyRent) continue
        summary.priceFrom = unit.monthlyRent
        summary.basis = unit.pricing
      }
    }
    result[type] = summary
  }
  return result
}

/** "8 slots open across 3 boarding houses, from ₱1,800 per person" */
export function openLine(type: PropertyType, { open, places, priceFrom, basis, perBed }: TypeOpenings) {
  const { one, many, shared } = TYPES[type]
  if (!open) return shared ? `No slots open in ${many} right now` : `No ${many} open right now`
  const price = priceFrom === null ? "" : `, from ${formatPeso(priceFrom)} ${basis === "per-bed" ? "per person" : "per month"}`
  const count = shared || perBed ? pluralize(open, "slot") : pluralize(open, one, many)
  const where = shared ? pluralize(places, one, many) : pluralize(places, "place")
  // "2 houses open across 2 places" says the same thing twice.
  if (!shared && open === places) return `${count} open${price}`
  return `${count} open ${places === 1 ? "in" : "across"} ${where}${price}`
}

/** How far apart the next lit window is, so they look scattered and not filled in from one corner. */
const SCATTER = 23

/** Which of a drawing's windows are lit: one for each open slot, or all of them when there are more slots than windows. */
export function litWindows(open: number, windows: number): boolean[] {
  const lit = Array.from({ length: windows }, () => false)
  for (let i = 0; i < Math.min(open, windows); i++) {
    let at = (i * SCATTER) % windows
    while (lit[at]) at = (at + 1) % windows
    lit[at] = true
  }
  return lit
}
