/*
 * On the landing page index.html shows the headline before the app's scripts have arrived, which
 * takes a slow phone some seconds. build-plugins/landing-start.ts puts it there.
 */

declare global {
  interface Window {
    /** Set on the landing page only. Done when the early headline has been painted. */
    headlineShown?: Promise<void>
  }
}

const early = () => document.getElementById("landing-start")
export const hasLandingStart = () => early() !== null

/** Takes the early headline away, and says how long it has been there, in milliseconds. */
export function endLandingStart() {
  const headline = early()
  if (!headline) return 0
  headline.remove()
  return performance.now() - Number(headline.dataset.since)
}

/** Building the page keeps a slow phone busy, so the headline is painted first. */
export function afterHeadline(render: () => void) {
  if (window.headlineShown) void window.headlineShown.then(render)
  else render()
}
