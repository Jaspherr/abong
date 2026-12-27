import { flushSync } from "react-dom"

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Whether the browser can morph one view into the next, and the person hasn't asked for less motion. */
export const canMorph = () => typeof document.startViewTransition === "function" && !reducedMotion()

/** Applies a state change as a view transition, or straight away where that isn't possible. */
export function morph(update: () => void) {
  if (!canMorph()) return update()
  document.startViewTransition(() => flushSync(update))
}
