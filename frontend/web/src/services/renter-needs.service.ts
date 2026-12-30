import { CASH_RANGE, DEFAULT_NEEDS, PEOPLE_RANGE, RENT_RANGE, type Needs } from "@/lib/needs"
import { deviceStore } from "./device-store"
import { STORAGE_KEYS } from "./storage-keys"

const within = (value: unknown, { min, max }: { min: number; max: number }) => typeof value === "number" && value >= min && value <= max

const isNeeds = (value: unknown): value is Needs => {
  if (typeof value !== "object" || value === null) return false
  const { rent, cash, people } = value as Partial<Needs>
  return within(rent, RENT_RANGE) && within(cash, CASH_RANGE) && within(people, PEOPLE_RANGE) && Number.isInteger(people)
}

/** The rent, move-in cash and number of people a renter is looking with. Kept on this device only. */
export const renterNeedsService = deviceStore<Needs>(STORAGE_KEYS.needs, DEFAULT_NEEDS, isNeeds)
