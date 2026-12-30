import type { Location } from "react-router"

export const SCROLL_STORAGE_KEY = "kasya:scroll"

/**
 * One saved position per history entry, so only Back and Forward find one. An entry the browser
 * opened itself has no key of its own ("default"), so those are told apart by address.
 */
const positionKey = (key: string | undefined, address: string) => (key && key !== "default" ? key : address)

export const scrollKey = (location: Location) => positionKey(location.key, location.pathname + location.search + location.hash)

/** A reload, or typing the address again, should start at the top: forget where this entry was. */
export function forgetPositionOnLoad() {
  try {
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[]
    if (entry?.type === "back_forward") return
    const saved = JSON.parse(sessionStorage.getItem(SCROLL_STORAGE_KEY) ?? "{}") as Record<string, number>
    const { pathname, search, hash } = window.location
    delete saved[positionKey((history.state as { key?: string } | null)?.key, pathname + search + hash)]
    sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(saved))
  } catch {
    // Without storage there is nothing saved to restore.
  }
}
