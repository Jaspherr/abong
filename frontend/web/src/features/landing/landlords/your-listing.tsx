import gsap from "gsap"
import { Flip } from "gsap/Flip"
import { Check, X } from "lucide-react"
import { Component, createRef, type RefObject } from "react"
import { Photo } from "@/components/common/photo"
import { formatPeso, pluralize } from "@/lib/format"
import { prefersReducedMotion } from "../motion/reduced-motion"
import { RollingNumber } from "../motion/rolling-number"
import type { HowItShows } from "./how-it-shows"

gsap.registerPlugin(Flip)

/** The card and each part of it, which move to their new places one by one. */
const PARTS = "[data-part]"

interface Props {
  /** Gets the space the card is in, which stays where it is while the card turns and shrinks. */
  space: RefObject<HTMLDivElement | null>
  rent: number
  beds: number
  look: HowItShows
}

/** A made-up room on a renter's page. It grows and shrinks with how well it fits them. */
export class YourListing extends Component<Props> {
  private readonly hinge = createRef<HTMLDivElement>()
  private animations?: gsap.Context
  private flip?: gsap.core.Timeline

  componentDidMount() {
    this.animations = gsap.context(() => {}, this.hinge.current ?? undefined)
  }

  /** Measures with the card facing forward, even while the section is still opening. */
  private facingForward<T>(measure: () => T): T {
    const { style } = this.hinge.current!
    const turned = style.transform
    style.transform = "none"
    const result = measure()
    style.transform = turned
    return result
  }

  getSnapshotBeforeUpdate(previous: Readonly<Props>): Flip.FlipState | null {
    const hinge = this.hinge.current
    if (!hinge || previous.look.shown === this.props.look.shown || prefersReducedMotion()) return null
    const { top, bottom } = hinge.getBoundingClientRect()
    if (bottom < 0 || top > window.innerHeight) return null
    return this.facingForward(() => Flip.getState(hinge.querySelectorAll(PARTS), { props: "fontSize,backgroundColor,borderRadius" }))
  }

  componentDidUpdate(_props: unknown, _state: unknown, before: Flip.FlipState | null) {
    const hinge = this.hinge.current
    if (!before || !hinge) return
    this.animations?.add(() => {
      this.flip?.kill()
      const parts = hinge.querySelectorAll(PARTS)
      const clear = "transform,translate,rotate,scale,width,height,maxWidth,maxHeight,minWidth,minHeight,fontSize,backgroundColor,borderRadius"
      gsap.set(parts, { clearProps: clear })
      this.facingForward(() => {
        this.flip = Flip.from(before, {
          targets: parts,
          duration: 0.62,
          ease: "expo.out",
          nested: true,
          props: "fontSize,backgroundColor,borderRadius",
          onComplete: () => gsap.set(parts, { clearProps: clear }),
        })
      })
    })
  }

  componentWillUnmount() {
    this.animations?.revert()
  }

  render() {
    const { space, rent, beds, look } = this.props
    const Icon = look.fits ? Check : X
    return (
      <div ref={space} className="l-yours" data-shown={look.shown}>
        <div ref={this.hinge} className="l-yours-hinge">
          <div className="l-yours-space">
            <p role="status" className="l-yours-why">
              {look.why}
            </p>
            <article data-part="card" className="l-yours-card" aria-label="How your room looks to a renter">
              <div data-part="picture" className="l-yours-picture">
                <Photo src="/photos/exterior-01.webp" alt="" sizes="(min-width: 941px) 40vw, 100vw" className="size-full" />
                <i className="l-yours-shade" aria-hidden="true" />
                <span className="l-yours-label rounded-sm bg-ink/80 px-1.5 py-0.5 text-caption font-medium text-white">Sample photo</span>
              </div>
              <div className="l-yours-text">
                <h3 data-part="name">Your boarding house</h3>
                <p data-part="area" className="l-yours-line">
                  An example in Dagupan City
                </p>
                <p data-part="price" className="l-yours-price">
                  <span className="l-peso">
                    <span className="sr-only">{formatPeso(rent)}</span>
                    <i aria-hidden="true" />
                    <span aria-hidden="true">
                      <RollingNumber value={Math.floor(rent / 1000)} by={rent} />,<RollingNumber value={Math.floor(rent / 100) % 10} by={rent} />
                      00
                    </span>
                  </span>{" "}
                  <small>per person</small>
                </p>
                <p data-part="beds" className="l-yours-line">
                  {pluralize(beds, "bed")} open
                </p>
                <ul data-part="note" className="l-notes">
                  <li data-fits={look.fits}>
                    <i aria-hidden="true">
                      <Icon strokeWidth={3} />
                    </i>
                    {look.note}
                  </li>
                </ul>
              </div>
            </article>
          </div>
        </div>
      </div>
    )
  }
}
