import gsap from "gsap"
import { Flip } from "gsap/Flip"
import { Component, createRef, type ReactNode } from "react"
import { prefersReducedMotion } from "../motion/reduced-motion"

gsap.registerPlugin(Flip)

/** Cards this far off the screen are moved without being animated. */
const NEAR = { above: 500, below: 700 }

/** Every card, and the lines between the groups. */
const MOVES = "[data-flip-id]"

/** Measuring the cards takes a slow phone a quarter of a second, and most answers are given further up the page. */
const onScreen = (grid: Element) => {
  const { top, bottom } = grid.getBoundingClientRect()
  return bottom > 0 && top < window.innerHeight
}

const nearScreen = (card: Element) => {
  const { top, bottom } = card.getBoundingClientRect()
  return bottom > -NEAR.above && top < window.innerHeight + NEAR.below
}

interface Props {
  /** The places in their order. A new one moves the cards. */
  changesWith: unknown
  className?: string
  children: ReactNode
}

/** Slides and resizes the cards from where they were to where they now belong. */
export class CardsMotion extends Component<Props> {
  private readonly grid = createRef<HTMLDivElement>()
  private animations?: gsap.Context
  private flip?: gsap.core.Timeline

  componentDidMount() {
    this.animations = gsap.context(() => {}, this.grid.current ?? undefined)
  }

  getSnapshotBeforeUpdate(previous: Readonly<Props>): Flip.FlipState | null {
    const grid = this.grid.current
    if (!grid || previous.changesWith === this.props.changesWith || prefersReducedMotion()) return null
    if (!onScreen(grid)) {
      this.flip?.progress(1)
      return null
    }
    return Flip.getState([...grid.querySelectorAll(MOVES)].filter(nearScreen))
  }

  componentDidUpdate(_props: unknown, _state: unknown, before: Flip.FlipState | null) {
    const grid = this.grid.current
    if (!before || !grid) return
    this.animations?.add(() => {
      this.flip?.kill()
      const cards = [...grid.querySelectorAll(MOVES)]
      // Left over from a move that this one interrupts.
      gsap.set(cards, { clearProps: "all" })
      this.flip = Flip.from(before, {
        targets: cards,
        duration: 0.62,
        ease: "power3.inOut",
        absolute: false,
        scale: false,
        nested: false,
        prune: true,
        onEnter: (entering) =>
          gsap.fromTo(entering, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.35, delay: 0.2, clearProps: "all" }),
        onComplete: () => gsap.set(cards, { clearProps: "all" }),
      })
    })
  }

  componentWillUnmount() {
    this.animations?.revert()
  }

  render() {
    return (
      <div ref={this.grid} className={this.props.className}>
        {this.props.children}
      </div>
    )
  }
}
