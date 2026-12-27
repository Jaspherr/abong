/** The Philippines keeps UTC+8 all year, so a fixed offset is exact. */
const OFFSET_MS = 8 * 60 * 60 * 1000

/** The calendar date in Manila at a moment, as yyyy-MM-dd, whatever the device's time zone. */
export const manilaDate = (at = Date.now()) => new Date(at + OFFSET_MS).toISOString().slice(0, 10)

/** The moment a Manila date (yyyy-MM-dd) and 24h time ("14:00") refer to. */
export const manilaMoment = (date: string, time: string) => Date.parse(`${date}T${time}:00+08:00`)
