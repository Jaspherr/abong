import type { Listing, PropertyType, RentalUnit } from "@/types"
import { slotCounts } from "./availability"
import { distanceText, formatPeso } from "./format"
import { WALKABLE_KM } from "./geo"
import { costPlan } from "./move-in"

/** What a renter can pay, each, and how many of them there are. */
export interface Needs {
  rent: number
  cash: number
  people: number
}

/** The top of each range means "no limit": nothing counts as over or short. */
export const RENT_RANGE = { min: 1500, max: 15_000, step: 250 } as const
export const CASH_RANGE = { min: 1500, max: 40_000, step: 500 } as const
export const PEOPLE_RANGE = { min: 1, max: 8 } as const
export const DEFAULT_NEEDS: Needs = { rent: 3000, cash: 6000, people: 1 }

export type FitSort = "fit" | "rent" | "cash" | "near" | "confirmed"

/** The parts of a listing that decide whether it fits. */
export type FitListing = Pick<
  Listing,
  | "id"
  | "type"
  | "units"
  | "terms"
  | "priceFrom"
  | "pricingBasis"
  | "exactLocation"
  | "anchorDistance"
  | "nearestUniversity"
  | "availabilityConfirmedAt"
>

type About = "open" | "room" | "rent" | "cash" | "school"

export interface FitNote {
  about: About
  text: string
}

export interface Fit<T extends FitListing = Listing> {
  listing: T
  /** What each person pays a month. */
  each: number
  /** Advance and deposit together, for each person. */
  moveIn: number
  /** How `each` is charged: per bed, for the whole unit, or one share of it. */
  basis: "bed" | "unit" | "split"
  reasons: FitNote[]
  problems: FitNote[]
  score: number
  /** Nothing stands in the way. */
  fits: boolean
}

/** Without a chosen school, only one this close is worth a mention. */
const SHORT_WALK_MINUTES = 12

interface Choice {
  unit: RentalUnit
  each: number
  moveIn: number
  basis: Fit["basis"]
  room: string
}

/** The room or beds this group would take today, at the lowest price for each person. */
function chooseRoom({ units, terms }: FitListing, people: number, now: number): Choice | undefined {
  const open = units.filter((unit) => slotCounts([unit], now).open > 0).sort((a, b) => a.monthlyRent - b.monthlyRent)
  const cost = (unit: RentalUnit) => {
    const { monthly, firstPayment } = costPlan(unit, terms, people).perPerson
    return { unit, each: monthly, moveIn: firstPayment }
  }

  // Beds are taken cheapest first, and everyone is told the highest rent among them.
  const beds = open.filter((unit) => unit.pricing === "per-bed").flatMap((unit) => Array.from({ length: slotCounts([unit], now).open }, () => unit))
  const lastBed = beds[people - 1]
  const whole = open.find((unit) => unit.pricing === "per-unit" && unit.capacity >= people)

  const choices: Choice[] = []
  if (lastBed) choices.push({ ...cost(lastBed), basis: "bed", room: `Beds for all ${people}` })
  if (whole) choices.push({ ...cost(whole), basis: people > 1 ? "split" : "unit", room: `Sleeps ${whole.capacity}` })
  return choices.sort((a, b) => a.each - b.each)[0]
}

/** How well a place suits a renter. Every point lost is something the card can say out loud. */
export function fitListing<T extends FitListing>(listing: T, needs: Needs, now = Date.now()): Fit<T> {
  const { rent, cash, people } = needs
  const slots = slotCounts(listing.units, now)
  const choice = chooseRoom(listing, people, now)
  const each = choice?.each ?? listing.priceFrom
  const moveIn = choice?.moveIn ?? listing.priceFrom * (listing.terms.advanceMonths + listing.terms.depositMonths)

  const reasons: FitNote[] = []
  const problems: FitNote[] = []
  let score = 100
  const fail = (about: About, text: string, points: number) => {
    problems.push({ about, text })
    score -= points
  }

  // A place that isn't open today can't also be short of room.
  if (slots.open === 0) fail("open", slots.soon > 0 ? "Opens soon" : "Full right now", 90)
  else if (!choice) fail("room", `No room for ${people}`, 70)

  const over = each - rent
  if (over <= 0) reasons.push({ about: "rent", text: over ? `${formatPeso(-over)} under your rent` : "Right on your rent" })
  else if (rent < RENT_RANGE.max) fail("rent", `${formatPeso(over)} over your rent`, 18 + Math.min(50, (over / rent) * 90))

  const short = moveIn - cash
  if (short <= 0 || cash >= CASH_RANGE.max) {
    reasons.push({ about: "cash", text: moveIn ? `${formatPeso(moveIn)} to move in` : "Nothing to pay before you move in" })
  } else {
    fail("cash", `${formatPeso(short)} short to move in`, 14 + Math.min(36, (short / cash) * 40))
  }

  const school = listing.anchorDistance
  const nearest = listing.nearestUniversity
  if (school && school.distanceKm <= WALKABLE_KM) {
    reasons.unshift({ about: "school", text: `About ${school.walkMinutes} min walk to ${school.label}` })
  } else if (school) {
    const away = `${distanceText(school.distanceKm, listing.exactLocation)} from ${school.label}`
    fail("school", away, 20 + Math.min(45, school.distanceKm * 5))
  } else if (nearest && nearest.walkMinutes <= SHORT_WALK_MINUTES) {
    reasons.push({ about: "school", text: `About ${nearest.walkMinutes} min walk to ${nearest.university.shortName}` })
  }

  if (people > 1 && choice) reasons.push({ about: "room", text: choice.room })

  score += Math.min(8, reasons.length * 2) - each / 4000 - (school ? school.distanceKm * 0.6 : 0)
  return {
    listing,
    each,
    moveIn,
    basis: choice?.basis ?? (listing.pricingBasis === "per-bed" ? "bed" : "unit"),
    reasons,
    problems,
    score,
    fits: problems.length === 0,
  }
}

const kmAway = ({ listing }: Fit<FitListing>) => (listing.anchorDistance ?? listing.nearestUniversity)?.distanceKm ?? Number.POSITIVE_INFINITY
const confirmed = ({ listing }: Fit<FitListing>) => Date.parse(listing.availabilityConfirmedAt)
/** Two places with no school nearby are equally far, and Infinity - Infinity isn't a number. */
const ascending = (a: number, b: number) => (a === b ? 0 : a - b)

const COMPARE: Record<FitSort, (a: Fit<FitListing>, b: Fit<FitListing>) => number> = {
  fit: (a, b) => b.score - a.score,
  rent: (a, b) => a.each - b.each,
  cash: (a, b) => a.moveIn - b.moveIn,
  near: (a, b) => ascending(kmAway(a), kmAway(b)),
  confirmed: (a, b) => confirmed(b) - confirmed(a),
}

/** Every place judged and put in order, in two groups that never mix: the ones that fit, and the rest. */
export function rankFits<T extends FitListing>(
  listings: readonly T[],
  needs: Needs,
  { sort, kind, now = Date.now() }: { sort: FitSort; kind?: PropertyType | null; now?: number },
): { fitting: Fit<T>[]; rest: Fit<T>[] } {
  const ranked = listings
    .filter((listing) => !kind || listing.type === kind)
    .map((listing) => fitListing(listing, needs, now))
    .sort((a, b) => COMPARE[sort](a, b) || b.score - a.score || a.each - b.each || a.listing.id.localeCompare(b.listing.id))
  return { fitting: ranked.filter((item) => item.fits), rest: ranked.filter((item) => !item.fits) }
}
