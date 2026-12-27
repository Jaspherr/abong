import type { Listing, RentalTerms, RentalUnit } from "@/types"
import { openSlots } from "./availability"

/** The unit a listing's "from" price comes from: the cheapest with a slot, or the cheapest overall when it's full. */
export function cheapestUnit(units: RentalUnit[]): RentalUnit | undefined {
  const open = units.filter((unit) => openSlots(unit) > 0)
  return (open.length ? open : units).reduce<RentalUnit | undefined>((low, unit) => (low && low.monthlyRent <= unit.monthlyRent ? low : unit), undefined)
}

/**
 * What a renter pays on move-in day: advance plus deposit, priced from the
 * cheapest open unit (or the lowest rent when nothing is open). An estimate
 * only; the landlord confirms the final amount.
 */
export function moveInEstimate(listing: Pick<Listing, "units" | "terms" | "priceFrom" | "pricingBasis">) {
  const unit = cheapestUnit(listing.units)
  const rent = unit?.monthlyRent ?? listing.priceFrom
  const advance = rent * listing.terms.advanceMonths
  const deposit = rent * listing.terms.depositMonths
  return {
    rent,
    advance,
    deposit,
    total: advance + deposit,
    /** How `rent` is charged: the unit's own basis, or the listing's when it has no units. */
    basis: unit?.pricing ?? listing.pricingBasis,
    /** False when every unit is taken and the estimate falls back to the listing's starting rent. */
    fromOpenUnit: unit !== undefined && openSlots(unit) > 0,
  }
}

/**
 * Where a figure comes from. "confirmed" is stated by the landlord in the listing, "estimated" is
 * worked out from those, and "ask" isn't stated anywhere.
 */
export type CostSource = "confirmed" | "estimated" | "ask"

const PLAN_MONTHS = 3

/** What one room costs to move into and to stay in for the first three months. */
export function costPlan(unit: Pick<RentalUnit, "monthlyRent" | "pricing" | "capacity">, terms: RentalTerms, sharing = 1) {
  const rent = unit.monthlyRent
  const advance = rent * terms.advanceMonths
  const deposit = rent * terms.depositMonths
  const firstPayment = advance + deposit
  // The advance is rent paid early, so the months it covers aren't charged again.
  const firstThreeMonths = firstPayment + rent * Math.max(0, PLAN_MONTHS - terms.advanceMonths)
  // A bed is already priced per person; only a whole unit is split.
  const people = unit.pricing === "per-bed" ? 1 : Math.min(Math.max(1, sharing), unit.capacity)
  const split = (amount: number) => Math.ceil(amount / people)
  const source = (value: CostSource) => value

  return {
    rent: { amount: rent, source: source("confirmed") },
    advance: { amount: advance, source: source("confirmed") },
    deposit: { amount: deposit, source: source("confirmed") },
    utilities: { source: source(terms.utilitiesIncluded ? "confirmed" : "ask") },
    firstPayment: { amount: firstPayment, source: source("estimated") },
    firstThreeMonths: { amount: firstThreeMonths, source: source("estimated") },
    perPerson: { people, monthly: split(rent), firstPayment: split(firstPayment), source: source("estimated") },
  }
}
