/*
 * What a renter is looking with. Apart from lib/fit.ts, which judges places by it: every page loads
 * the services, and they only need to know what the answers can be.
 */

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
