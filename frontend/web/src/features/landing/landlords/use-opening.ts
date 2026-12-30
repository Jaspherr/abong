import gsap from "gsap"
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useReducedMotion } from "../motion/reduced-motion"
import { progress, useScrollEffect } from "../motion/use-scroll-effect"

/** One part of the opening, and how far the scroll has taken it. */
interface Part {
  timeline: gsap.core.Timeline
  scrolled: () => number
  /** Where the timeline is heading. */
  to: number
  /** Finished early because the landlord started using the section. */
  held: boolean
}

const glide = (part: Part, to: number, duration: number) => {
  if (part.to === to) return
  part.to = to
  gsap.to(part.timeline, { progress: to, duration, ease: "power3", overwrite: true })
}

const finish = (part: Part) => {
  if (part.held || part.scrolled() === 1) return
  part.held = true
  glide(part, 1, 0.7)
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/** The ink opens from a doorway in the middle to the full width. */
function door(timeline: gsap.core.Timeline, section: HTMLElement, duration: number) {
  const panel = section.querySelector<HTMLElement>(".l-door")!
  const state = { open: 0 }
  const draw = () => {
    if (state.open > 0.999) {
      panel.style.clipPath = ""
      return
    }
    const width = section.clientWidth
    const half = width * (0.12 + 0.38 * smooth(state.open))
    const round = half * (1 - state.open) ** 1.35
    const side = width / 2 - half
    panel.style.clipPath = `inset(0 ${side}px 0 ${side}px round ${round}px ${round}px 0 0)`
  }
  timeline.to(state, { open: 1, duration, onUpdate: draw }, 0)
  draw()
}

function words(timeline: gsap.core.Timeline, at: number) {
  const now = { immediateRender: true }
  const rise = (target: string, start: number) =>
    timeline.fromTo(target, { y: 44, opacity: 0 }, { ...now, y: 0, opacity: 1, duration: 0.2, ease: "power2.out" }, at + start)
  timeline
    .fromTo(
      ".l-own-title > span > span",
      { yPercent: 118, rotationX: -62 },
      { ...now, yPercent: 0, rotationX: 0, duration: 0.3, stagger: 0.075, ease: "power3.out" },
      at,
    )
    .fromTo(".l-own-intro", { y: 34, opacity: 0 }, { ...now, y: 0, opacity: 1, duration: 0.2, ease: "power2.out" }, at + 0.17)
  rise(".l-own-rent", 0.25)
  timeline.fromTo(".l-own-slider", { "--drawn": 0 }, { ...now, "--drawn": 1, duration: 0.26, ease: "power2.inOut" }, at + 0.28)
  rise(".l-own-beds", 0.33)
  rise(".l-own-go", 0.41)
}

/** The listing swings in on its left edge, like a door. */
function listing(timeline: gsap.core.Timeline, at: number) {
  const now = { immediateRender: true }
  timeline
    .fromTo(".l-yours-hinge", { transformPerspective: 1700, rotationY: 84 }, { ...now, rotationY: 0, duration: 0.36, ease: "power2.out" }, at)
    .fromTo(".l-yours-picture", { "--zoom": 1.34 }, { ...now, "--zoom": 1.07, duration: 0.42, ease: "power2.out" }, at)
    .fromTo(".l-yours-shade", { opacity: 0.86 }, { ...now, opacity: 0, duration: 0.3, ease: "power1.out" }, at + 0.02)
    .fromTo(".l-yours-text > *", { opacity: 0, x: 34 }, { ...now, opacity: 1, x: 0, duration: 0.13, stagger: 0.035, ease: "power2.out" }, at + 0.2)
}

/**
 * Opens the landlord section with the scroll, forwards and back. Returns a function that finishes it
 * at once, for when someone starts using the controls. With reduced motion it is simply open.
 */
export function useOpening(ref: RefObject<HTMLElement | null>) {
  const reduced = useReducedMotion()
  const narrow = useMediaQuery("(max-width: 940px)")
  const parts = useRef<Part[]>([])

  const follow = () => {
    for (const part of parts.current) {
      const scrolled = part.scrolled()
      // The scroll has caught up, or the section is out of sight: it leads again from here.
      if (scrolled === 1 || scrolled === 0) part.held = false
      glide(part, part.held ? 1 : scrolled, 0.35)
    }
  }

  useLayoutEffect(() => {
    const section = ref.current
    if (!section || reduced) return
    const add = (build: (timeline: gsap.core.Timeline) => void, scrolled: () => number) => {
      const timeline = gsap.timeline({ paused: true, defaults: { ease: "none" } })
      build(timeline)
      const to = scrolled()
      timeline.progress(to)
      parts.current.push({ timeline, scrolled, to, held: false })
    }
    const top = (element: Element) => element.getBoundingClientRect().top / window.innerHeight
    const build = () => {
      if (narrow) {
        add(
          (timeline) => {
            door(timeline, section, 0.42)
            words(timeline, 0.16)
            timeline.set({}, {}, 1)
          },
          () => progress(top(section), 1, 0.08),
        )
        const space = section.querySelector(".l-yours")!
        add(
          (timeline) => listing(timeline, 0),
          () => progress(top(space), 0.98, 0.4),
        )
      } else {
        add(
          (timeline) => {
            door(timeline, section, 0.5)
            words(timeline, 0.3)
            listing(timeline, 0.5)
            timeline.set({}, {}, 1)
          },
          () => progress(top(section), 1, 0),
        )
      }
    }
    // Before the next paint, but not while the page is still being built: this measures the section.
    let context: gsap.Context | undefined
    const frame = requestAnimationFrame(() => {
      context = gsap.context(build, section)
    })
    return () => {
      cancelAnimationFrame(frame)
      for (const { timeline } of parts.current) gsap.killTweensOf(timeline)
      parts.current = []
      context?.revert()
      section.querySelector<HTMLElement>(".l-door")!.style.clipPath = ""
    }
  }, [ref, reduced, narrow])

  useScrollEffect(follow, !reduced)

  return useCallback(() => parts.current.forEach(finish), [])
}
