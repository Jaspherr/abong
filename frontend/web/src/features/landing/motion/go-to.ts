import type { MouseEvent } from "react"
import { prefersReducedMotion } from "./reduced-motion"

/** Scrolls to a part of the page and moves focus to its heading, so a keyboard or screen reader carries on from there. */
export function goTo(id: string, { block = "start", focus = "h2, h3" }: { block?: ScrollLogicalPosition; focus?: string } = {}) {
  const target = document.getElementById(id)
  if (!target) return
  target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block })
  const lands = target.matches(focus) ? target : target.querySelector<HTMLElement>(focus)
  if (!lands) return
  if (lands.matches("h1, h2, h3")) lands.tabIndex = -1
  lands.focus({ preventScroll: true })
}

/** For a real link to a section: glides there on a plain click. Opening it in a new tab still works. */
export function glideTo(id: string) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    goTo(id)
  }
}

/** Back to the four answers, with the first one ready to change. */
export const goToAnswers = () => goTo("fit", { block: "center", focus: "input" })
