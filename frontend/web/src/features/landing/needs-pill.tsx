import { useRef, useState } from "react"
import { RENT_RANGE } from "@/lib/needs"
import { pluralize } from "@/lib/format"
import { goToAnswers } from "./motion/go-to"
import { useScrollEffect } from "./motion/use-scroll-effect"
import { useNumbers, useResults } from "./needs-context"
import { Peso } from "./peso"

/** Scrolling up this far brings it back. */
const COMES_BACK_AFTER = 60

/** The answers in short, once the search has left the screen. Steps aside while reading on, and at the landlords' part. */
export function NeedsPill() {
  const { needs } = useNumbers()
  const { status, fitting } = useResults()
  const [shown, setShown] = useState(false)
  const scroll = useRef({ y: 0, up: 0, aside: true })

  useScrollEffect(() => {
    const last = scroll.current
    const moved = window.scrollY - last.y
    last.y = window.scrollY
    if (moved > 0) {
      last.up = 0
      last.aside = true
    } else {
      last.up -= moved
      if (last.up > COMES_BACK_AFTER) last.aside = false
    }

    const searchGone = (document.getElementById("fit")?.getBoundingClientRect().bottom ?? 0) < 0
    const landlords = document.getElementById("own")?.getBoundingClientRect().top ?? Infinity
    setShown(searchGone && !last.aside && landlords > window.innerHeight * 0.6)
  })

  return (
    <div className="l-pill" data-shown={shown}>
      <span>
        {status === "ready" && `${fitting.length} fit, `}
        <Peso amount={needs.rent} orMore={needs.rent >= RENT_RANGE.max} /> each
        {needs.people > 1 && `, ${pluralize(needs.people, "person", "people")}`}
      </span>
      <button type="button" onClick={goToAnswers}>
        Change
      </button>
    </div>
  )
}
