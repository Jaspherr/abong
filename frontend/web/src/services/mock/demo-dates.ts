/**
 * The demo is saved in the browser on the first visit, dates included. Left alone it ages: a
 * month later every viewing has passed and every listing looks abandoned. After a week away,
 * the whole saved demo moves forward together, so its dates keep their order and spacing.
 * Shorter gaps are left as real time, so viewings still pass while someone is using the demo.
 */

const DAY = 24 * 60 * 60 * 1000
const REFRESH_AFTER_DAYS = 7

/** Whole days to move a saved demo forward, from the same untouched seed date then and now. 0 leaves it as it is. */
export function staleDemoDays(savedSeedDate: string | undefined, freshSeedDate: string) {
  const days = Math.floor((Date.parse(freshSeedDate) - Date.parse(savedSeedDate ?? "")) / DAY)
  return days >= REFRESH_AFTER_DAYS ? days : 0
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/

/** Moves every value that is a date or timestamp. Text that only mentions a date is left alone. */
export function shiftDates<T>(value: T, days: number): T {
  if (typeof value === "string") {
    if (!DATE.test(value) && !TIMESTAMP.test(value)) return value
    const moved = new Date(Date.parse(value) + days * DAY).toISOString()
    return (DATE.test(value) ? moved.slice(0, 10) : moved) as T
  }
  if (Array.isArray(value)) return value.map((item) => shiftDates(item, days)) as T
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shiftDates(item, days)])) as T
  }
  return value
}
