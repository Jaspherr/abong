import { prefersReducedMotion } from "../motion/reduced-motion"

/** Marks the ring in the header that saved places go to. */
export const SAVED_RING = "data-saved-ring"

const SVG = "http://www.w3.org/2000/svg"
const STEPS = 20

/** A place was just saved: a small key flies from its heart to the ring in the header, which swings when it lands. */
export function flyKey(from: Element) {
  if (prefersReducedMotion()) return
  const start = from.getBoundingClientRect()
  const ring = document.querySelector(`[${SAVED_RING}]`)
  const box = ring?.getBoundingClientRect()
  // Scrolled away, the ring is somewhere above, so the key leaves by the top corner.
  const onScreen = box && box.width > 0 && box.bottom > 0
  const end = onScreen ? { x: box.left + 3, y: box.top + 6 } : { x: window.innerWidth - 60, y: -40 }
  const [x, y] = [start.left + start.width / 2 - 11, start.top + 4]

  const key = document.createElementNS(SVG, "svg")
  key.setAttribute("class", "l-flying-key")
  key.setAttribute("viewBox", "0 0 22 34")
  key.setAttribute("aria-hidden", "true")
  key.innerHTML = '<circle cx="11" cy="8" r="5.5"/><path d="M11 13.5V31M11 30h5M11 24.5h4"/>'
  document.body.append(key)

  const path = Array.from({ length: STEPS + 1 }, (_, step) => {
    const t = step / STEPS
    const across = 1 - (1 - t) ** 2
    const down = t * t * (3 - 2 * t)
    const rise = Math.sin(Math.PI * t) * 60
    return {
      transform: `translate(${x + (end.x - x) * across}px, ${y + (end.y - y) * down - rise}px) rotate(${380 * t - 20}deg) scale(${1.5 - 0.7 * t})`,
      opacity: t > 0.93 ? 0.2 : 1,
    }
  })
  const flight = key.animate(path, { duration: 760, easing: "cubic-bezier(.45, .05, .35, 1)" })
  void flight.finished.finally(() => {
    key.remove()
    const swing = ["0deg", "-24deg", "15deg", "-7deg", "0deg"].map((rotate) => ({ rotate }))
    ring?.querySelector("g")?.animate(swing, { duration: 620, easing: "ease-out" })
  })
}
