import { useState } from "react"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useSeen } from "@/hooks/use-seen"

const VISIT_KEY = "kasya:door-opened"

function openedThisVisit() {
  try {
    return sessionStorage.getItem(VISIT_KEY) !== null
  } catch {
    // Without storage it can't be remembered, so it doesn't play at all.
    return true
  }
}

function rememberOpened() {
  try {
    sessionStorage.setItem(VISIT_KEY, "1")
  } catch {
    // Nothing to remember it in.
  }
}

/**
 * The logo's arch, opening onto the photo behind it. It plays once a visit, the first time the photo
 * is on screen, and only ever covers the photo: words, prices and links lie over it or beside it.
 * It must come after the photo in the same parent, because the CSS holds it while the photo loads.
 */
export function DoorReveal() {
  const still = useMediaQuery("(prefers-reduced-motion: reduce)")
  const [done, setDone] = useState(openedThisVisit)
  const [ref, seen] = useSeen<HTMLDivElement>()
  if (done || still) return null

  return (
    <div ref={ref} data-door={seen ? "open" : "shut"} aria-hidden="true" className="door-reveal pointer-events-none absolute inset-0 overflow-hidden">
      <svg viewBox="0 0 32 32" preserveAspectRatio="xMidYMid slice" className="size-full overflow-visible">
        {/* The arch from the logo, cut out of a wall that reaches past every edge. */}
        <g onAnimationStart={rememberOpened} onAnimationEnd={() => setDone(true)}>
          {/* Drawn at the size it ends at and shrunk to start, so its edge stays sharp. */}
          <path
            transform="translate(16 17.5) scale(4.5) translate(-16 -17.5)"
            d="M-16 -16H48V50H-16ZM9.5 26V15.5a6.5 6.5 0 0 1 13 0V26Z"
            fillRule="evenodd"
            strokeWidth="0.5"
            className="fill-primary stroke-primary-foreground"
          />
        </g>
      </svg>
    </div>
  )
}
