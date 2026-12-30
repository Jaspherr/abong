import gsap from "gsap"
import type { SceneBoard } from "../scene-board"
import { max, PI } from "./maths"
import type { Stage } from "./stage"
import { type Pose, turned } from "./travelling-key"

/* The best fit's card has a lock in its top edge. The renter's key goes in, turns, and turns back: it fits. */

const UNIT = 58

export function createBestFitLock(stage: Stage, board: SceneBoard) {
  /** How far the key is pulled out, and how far it's turned. */
  const key = { pulled: 0, turned: 0 }
  let docked = false
  let best: string | null = null
  let atLock = false
  stage.signal.addEventListener("abort", () => gsap.killTweensOf(key))

  const card = () => board.get("places")?.section.querySelector<HTMLElement>('.l-card[data-size="best"]') ?? null
  /** On narrow windows there's no room for the key above the card, so it goes by. */
  const here = () => window.innerWidth > 860 && Boolean(board.get("places")?.best) && card() !== null

  /** Halfway between the order on the left and the link on the right. */
  const middle = (box: DOMRect) => {
    const { section } = board.get("places")!
    const order = section.querySelector(".l-sort")?.getBoundingClientRect()
    const link = section.querySelector(".l-toolbar > .l-link")?.getBoundingClientRect()
    return ((order?.right ?? box.left) + (link?.left ?? box.right)) / 2
  }

  const pulse = () =>
    card()?.animate(
      [
        { boxShadow: "0 0 0 0 var(--l-ink)", easing: "ease-out" },
        { boxShadow: "0 0 0 5px var(--l-ink)", offset: 0.3 },
        { boxShadow: "0 0 0 1px var(--l-line)" },
      ],
      { duration: 800, easing: "ease-out" },
    )
  const turn = () => {
    gsap.killTweensOf(key)
    gsap
      .timeline({ onUpdate: stage.kick })
      .to(key, { pulled: 0, duration: 0.2, ease: "power2.in" })
      .to(key, { turned: PI / 2, duration: 0.26, ease: "power2.inOut", onComplete: pulse })
      .to(key, { turned: 0, duration: 0.42, ease: "power3.out" }, "+=0.12")
  }

  return {
    here,
    moving: () => key.pulled > 0.001 || key.turned > 0.001,
    pose: (): Pose => {
      const box = card()!.getBoundingClientRect()
      return {
        x: middle(box),
        y: max(-320, box.top - UNIT * (0.93 + key.pulled * 1.25)),
        z: 0,
        unit: UNIT,
        turn: turned(0, key.turned, 0),
        shade: 0.2,
        wall: -26,
      }
    },
    /** Another place fits best: the key comes out, waits for the new card, and tries that. */
    update: () => {
      const next = board.get("places")?.best ?? null
      if (next !== best && next && atLock && !stage.still) {
        gsap.killTweensOf(key)
        gsap.to(key, { pulled: 1, duration: 0.24, ease: "power2.out", onUpdate: stage.kick, onComplete: () => void gsap.delayedCall(0.26, turn) })
      }
      best = next
    },
    /** One frame. `arrived`: the key is in the lock. `near`: it's closer to this stop than to any other. */
    step: (arrived: boolean, near: boolean) => {
      if (arrived && !docked && !stage.still) turn()
      docked = atLock = arrived
      const spot = board.get("places")
      if (!spot) return
      const { lock, section } = spot
      const shown = near && here()
      lock.toggleAttribute("data-shown", shown)
      if (!shown) return
      const [box, outer] = [card()!.getBoundingClientRect(), section.getBoundingClientRect()]
      lock.style.transform = `translate(${(middle(box) - outer.left).toFixed(1)}px,${(box.top - outer.top).toFixed(1)}px)`
    },
  }
}
