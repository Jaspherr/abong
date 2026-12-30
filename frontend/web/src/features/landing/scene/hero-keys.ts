import { Group, type Object3D } from "three"
import { createCarry, type Flight, type Home } from "./carry"
import { createHand } from "./hand"
import { KeySet } from "./keyring"
import type { Materials } from "./materials"
import { abs, between, clamp, hypot, lerp, min } from "./maths"
import type { PieceName } from "./outlines"
import type { Stage } from "./stage"
import { type Pose, poseOf } from "./travelling-key"

/** The room the keys take up where they lie, in key units from the ring. landing.css places the still picture by the same numbers. */
const ROOM = { left: 0.76, right: 2.56, top: 0.46, bottom: 2.06 }

/** The keys fly in from the lower left: from this far away, in seconds. */
const FLIGHT = { slide: 1.35, turn: 1.5, z: 420, turnX: 1.2, turnY: 2.4, turnZ: -4.2 }
const easeOut = (share: number) => 1 - (1 - share) ** 4
/** Goes a little too far and comes back. */
const easeOutBack = (share: number) => 1 + (share - 1) ** 2 * (2.25 * (share - 1) + 1.25)

export type SceneState =
  /** The still picture is showing. */
  | "still"
  /** The keys are flying in. */
  | "entering"
  /** They're in their place and can be picked up. */
  | "ready"

/** The parts of the page the keys in the hero need. */
export interface HeroParts {
  /** The space left for the keys beside the headline, and the still picture in it. */
  place: HTMLElement
  picture: HTMLElement
  shadowCanvas: HTMLCanvasElement
  keysCanvas: HTMLCanvasElement
  /** The parts of the page the keys can be picked up and carried on: the hero and the header. */
  surfaces: HTMLElement[]
}

interface Models {
  brass: Object3D
  steel: Object3D
  tag: Object3D
}

/** The keys in the hero: where they lie, how they fly in, and when they can be picked up. */
export function createHeroKeys(stage: Stage, parts: HeroParts, materials: Materials, { brass, steel, tag }: Models, onState: (state: SceneState) => void) {
  const { place, picture, shadowCanvas, keysCanvas, surfaces } = parts
  const { still, signal } = stage
  const set = new KeySet<PieceName>(materials, [
    { name: "brass", object: brass, at: 0.42, rest: [0, 0.3, 0.52], depth: -0.16, mass: 1.1 },
    { name: "steel", object: steel, at: 1.02, rest: [0, -0.22, 1.06], depth: 0.02, mass: 1 },
    { name: "tag", object: tag, at: -0.42, rest: [0.05, 0.3, -0.16], depth: 0.16, mass: 1.3 },
  ])
  const root = new Group()
  root.add(set.root)
  stage.add(root)
  const renters = set.pieces.find(({ name }) => name === "steel")!

  let settled: SceneState = "still"
  /** The browser has taken the graphics card away, so the still picture is showing again. */
  let lost = false
  let inView = true

  const home = (): Home => {
    const box = place.getBoundingClientRect()
    const width = ROOM.left + ROOM.right
    const height = ROOM.top + ROOM.bottom
    const unit = min(box.width / width, box.height / height)
    return {
      x: box.left + (box.width - width * unit) * (window.innerWidth > 860 ? 0.7 : 0.5) + ROOM.left * unit,
      y: box.top + (box.height - height * unit) * 0.5 + ROOM.top * unit,
      unit,
    }
  }
  /** How far the page has been scrolled away from the hero. */
  const leaving = () => {
    const end = keysCanvas.getBoundingClientRect().bottom + window.scrollY
    return between(window.scrollY, 24, end - window.innerHeight * 0.1)
  }
  const flight: Flight = { x: 0, y: 0, z: 0, turnX: 0, turnY: 0, turnZ: 0 }
  let flown = Infinity
  /** Only at the top of the page, once they have arrived. */
  const canHold = () =>
    settled === "ready" && !lost && inView && leaving() <= 0.02 && abs(flight.x) + abs(flight.y) < 3 && abs(flight.turnZ) + abs(flight.turnY) < 0.08

  const carry = createCarry(stage, {
    set,
    root,
    shadowCanvas,
    keysCanvas,
    home,
    flight,
    middle: { x: (ROOM.right - ROOM.left) / 2, y: (ROOM.bottom - ROOM.top) / 2 },
    canHold,
  })
  const pointer = { x: 0, y: 0 }
  const hand = createHand(stage, {
    carry,
    keysCanvas,
    surfaces,
    canHold,
    onMove: (event, overKeys) => {
      if (still || !inView) return
      pointer.x = event.clientX / window.innerWidth - 0.6
      pointer.y = event.clientY / window.innerHeight - 0.35
      if (!overKeys || carry.inFront()) return
      const quickness = clamp((hypot(event.movementX, event.movementY) - 3) / 14)
      set.knock(clamp(event.movementX / 24, -1, 1) * 0.42, clamp(event.movementY / 34, -1, 1) * 0.25, 0.42 * quickness)
    },
  })

  const settle = () => {
    settled = "ready"
    onState(settled)
  }
  const fly = (seconds: number) => {
    if (flown >= FLIGHT.turn) return false
    flown += seconds
    const slide = clamp(flown / FLIGHT.slide)
    const turn = 1 - easeOut(clamp(flown / FLIGHT.turn))
    flight.x = lerp(window.innerWidth * -0.62, 0, easeOut(slide))
    flight.y = lerp(window.innerHeight * 0.75, 0, easeOutBack(slide))
    flight.z = FLIGHT.z * turn
    flight.turnX = FLIGHT.turnX * turn
    flight.turnY = FLIGHT.turnY * turn
    flight.turnZ = FLIGHT.turnZ * turn
    if (flown >= FLIGHT.turn) settle()
    return true
  }

  const view = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting
      stage.refresh()
    },
    { rootMargin: "60px" },
  )
  view.observe(shadowCanvas)
  const room = new ResizeObserver(stage.refresh)
  room.observe(place)
  signal.addEventListener("abort", () => {
    view.disconnect()
    room.disconnect()
  })

  return {
    draw: carry.draw,
    /** Waits for the moment they're due to fly in, or for the still picture they take the place of. */
    enter: async () => {
      const [arrival] = picture.getAnimations()
      const due = Number(arrival?.effect?.getTiming().delay ?? 0) - Number(arrival?.currentTime ?? 0)
      if (arrival && due > 0) {
        await new Promise((resolve) => setTimeout(resolve, due))
        flown = 0
        settled = "entering"
      } else {
        // Too late to fly in. The still picture is in exactly the same place, so nobody sees the change.
        await arrival?.finished.catch(() => null)
      }
    },
    /** One frame. `travelling`: the renter's key is somewhere else on the page. */
    step: (seconds: number, travelling: boolean) => {
      const entering = settled === "entering" && flown === 0
      const flying = fly(seconds)
      if (entering) onState(settled)
      if (!inView) return flying
      renters.pivot.visible = !travelling
      hand.look()
      const moving = carry.step(seconds, pointer, leaving())
      return moving || flying || !(still || stage.asleep())
    },
    /** Draws them where the page is now. */
    show: () => {
      if (!inView) return
      carry.draw()
      if (settled === "still") settle()
    },
    /** Where the renter's key lies. */
    renters: (): Pose => {
      carry.place()
      return { ...poseOf(renters.pivot, stage), shade: 0.24, wall: -home().unit * 0.62, onYellow: true }
    },
    lose: () => {
      lost = true
      hand.letGo()
      onState("still")
    },
    restore: () => {
      lost = false
      onState(settled)
    },
  }
}
