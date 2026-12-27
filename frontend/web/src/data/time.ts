import { manilaDate } from "@/lib/manila-time"

/** Mock timestamps are relative to "now". A saved demo is moved forward on later visits: services/mock/demo-dates.ts. */
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

export const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString()
export const daysAgo = (days: number, hours = 0) => new Date(Date.now() - days * DAY - hours * HOUR).toISOString()
export const daysFromNow = (days: number) => manilaDate(Date.now() + days * DAY)
