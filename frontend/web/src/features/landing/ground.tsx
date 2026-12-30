import { useRef } from "react"
import { useReducedMotion } from "./motion/reduced-motion"
import { progress, useScrollEffect } from "./motion/use-scroll-effect"

/**
 * The yellow behind the first screen. It turns into the page's own ground as the search leaves, so
 * no line ever crosses the places. With reduced motion the hero is simply yellow and scrolls away.
 */
export function Ground() {
  const ref = useRef<HTMLDivElement>(null)
  const still = useReducedMotion()

  useScrollEffect(() => {
    const ground = ref.current
    const hero = document.getElementById("top")
    if (!ground || !hero) return
    const screen = window.innerHeight
    const heroEnds = window.scrollY + hero.getBoundingClientRect().bottom - screen * 0.26
    const faded = progress(window.scrollY, screen * 0.22, heroEnds)
    ground.style.opacity = String(1 - faded)
    ground.style.visibility = faded === 1 ? "hidden" : "visible"
  }, !still)

  return <div ref={ref} className="l-ground" aria-hidden="true" />
}
