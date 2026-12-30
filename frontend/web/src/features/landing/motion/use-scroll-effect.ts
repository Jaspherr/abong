import { useLayoutEffect, useRef } from "react"

/**
 * Runs `update` before the next paint, and again whenever the page scrolls or changes size, at most
 * once a frame. Never sooner: measuring while the page is still being built lays it all out twice.
 * `update` works out its value from where things are, never from how far the page has moved, so a
 * jump to the end, a resize and the Back button all land right.
 */
export function useScrollEffect(update: () => void, active = true) {
  const latest = useRef(update)
  useLayoutEffect(() => {
    latest.current = update
  })

  useLayoutEffect(() => {
    if (!active) return
    let frame = 0
    const run = () => {
      frame = 0
      latest.current()
    }
    const ask = () => {
      frame ||= requestAnimationFrame(run)
    }
    ask()
    window.addEventListener("scroll", ask, { passive: true })
    window.addEventListener("resize", ask)
    const sizes = new ResizeObserver(ask)
    sizes.observe(document.body)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", ask)
      window.removeEventListener("resize", ask)
      sizes.disconnect()
    }
  }, [active])
}

/** How far `value` is from `from` to `to`, kept between 0 and 1. */
export const progress = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)))
