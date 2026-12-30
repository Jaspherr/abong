import { useLayoutEffect, useRef } from "react"
import { prefersReducedMotion } from "./reduced-motion"

/** A number that rolls up when it grows and down when it shrinks. */
export function RollingNumber({ value, by = value }: { value: number; /** The whole amount, when this is one digit of it: a 9 that turns to 0 is still going up. */ by?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const last = useRef({ value, by })

  useLayoutEffect(() => {
    const grew = by > last.current.by
    const changed = value !== last.current.value
    last.current = { value, by }
    if (!changed) return
    if (prefersReducedMotion()) return
    const roll = ref.current?.animate([{ transform: `translateY(${grew ? 70 : -70}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], {
      duration: 320,
      easing: "cubic-bezier(.23, 1, .32, 1)",
    })
    return () => roll?.cancel()
  }, [value, by])

  return (
    <span className="l-roll">
      <span ref={ref}>{value}</span>
    </span>
  )
}
