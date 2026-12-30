import type { Location } from "react-router"

export const SCROLL_STORAGE_KEY = "kasya:scroll"

/**
 * One saved position per history entry, so only Back and Forward find one. An entry the browser
 * opened itself has no key of its own ("default"), so those are told apart by address.
 */
const positionKey = (key: string | undefined, address: string) => (key && key !== "default" ? key : address)

export const scrollKey = (location: Location) => positionKey(location.key, location.pathname + location.search + location.hash)

const cameBack = () => (performance.getEntriesByType("navigation") as PerformanceNavigationTiming[])[0]?.type === "back_forward"
const savedPositions = () => JSON.parse(sessionStorage.getItem(SCROLL_STORAGE_KEY) ?? "{}") as Record<string, number>
/** The key of the page the browser has just opened. */
const openedKey = () => {
  const { pathname, search, hash } = window.location
  return positionKey((history.state as { key?: string } | null)?.key, pathname + search + hash)
}

/** A reload, or typing the address again, should start at the top: forget where this entry was. */
export function forgetPositionOnLoad() {
  try {
    if (cameBack()) return
    const saved = savedPositions()
    delete saved[openedKey()]
    sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(saved))
  } catch {
    // Without storage there is nothing saved to restore.
  }
}

/** The page has everything on it by then, or something is wrong. */
const GROWS_FOR = 6000

/**
 * Coming back from another site opens the page again, and its position is restored while it's still
 * short. So it's put back each time the page grows, until everything is there or someone takes over.
 */
export function returnToPosition() {
  const until = new AbortController()
  const stop = () => until.abort()
  try {
    const opened = openedKey()
    const y = cameBack() ? savedPositions()[opened] : undefined
    if (!y) return stop
    const grown = new ResizeObserver(() => (openedKey() === opened ? window.scrollTo({ top: y, behavior: "instant" }) : stop()))
    grown.observe(document.body)
    until.signal.addEventListener("abort", () => grown.disconnect())
    for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) window.addEventListener(event, stop, { passive: true, signal: until.signal })
    const timer = setTimeout(stop, GROWS_FOR)
    until.signal.addEventListener("abort", () => clearTimeout(timer))
  } catch {
    // Without storage there is nothing saved to restore.
  }
  return stop
}
