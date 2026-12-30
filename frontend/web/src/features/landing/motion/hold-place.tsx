import { Component, type ReactNode } from "react"

/** Sections below the places. When something above them changes height, whichever of these is being read has to stay put. */
const HOLDS = ["#inside", "#campus", "#cost", "#own"]
/** Cards take .62s to move and the new ones another .55s to appear. */
const SETTLES_MS = 1100

interface Held {
  section: Element
  top: number
}

/** The last section that starts above the middle of the window. In the footer that's the landlords' part, just above it. */
function beingRead(): Held | null {
  const middle = window.innerHeight * 0.55
  for (const id of HOLDS.toReversed()) {
    const section = document.querySelector(id)
    const top = section?.getBoundingClientRect().top
    if (section && top !== undefined && top < middle) return { section, top }
  }
  return null
}

/**
 * Keeps what someone is reading where it is while the places above it are sorted again, or a section
 * above it arrives. The page turns the browser's own scroll anchoring off, because it can't follow
 * cards that are moving.
 */
export class HoldPlace extends Component<{ changesWith: readonly unknown[]; children: ReactNode }> {
  private release?: () => void

  getSnapshotBeforeUpdate(previous: Readonly<{ changesWith: readonly unknown[] }>): Held | null {
    return this.props.changesWith.every((value, i) => value === previous.changesWith[i]) ? null : beingRead()
  }

  componentDidUpdate(_props: unknown, _state: unknown, held: Held | null) {
    if (held) this.hold(held)
  }

  componentWillUnmount() {
    this.release?.()
  }

  private hold({ section, top }: Held) {
    this.release?.()
    let expected = window.scrollY
    let wanted = top
    const correct = () => {
      // Their own scrolling moves the page as usual. Only what the cards add is taken back.
      wanted -= window.scrollY - expected
      const off = section.getBoundingClientRect().top - wanted
      if (Math.abs(off) > 0.5) window.scrollBy({ top: off, behavior: "instant" })
      expected = window.scrollY
    }
    correct()
    // After layout and before paint, so a correction is never seen.
    const sizes = new ResizeObserver(correct)
    const page = section.closest("main")
    if (page) sizes.observe(page)
    const timer = window.setTimeout(() => this.release?.(), SETTLES_MS)
    this.release = () => {
      window.clearTimeout(timer)
      sizes.disconnect()
      this.release = undefined
    }
  }

  render() {
    return this.props.children
  }
}
