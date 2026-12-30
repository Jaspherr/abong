import { Group, type Object3D, Vector3 } from "three"
import { HOOK_DEPTH } from "./hardware"
import { createSplitRing, RING_RADIUS } from "./keyring"
import type { Materials } from "./materials"
import { abs, asin, ceil, clamp, cos, lerp, max, min, PI, sign, sin, smooth } from "./maths"

/*
 * How the landlord's ring, its tag and its keys hang and swing. Lengths are in key units and the hook
 * is the origin. Three angles: to the side, towards you, and around itself.
 */

/** Where the ring rests on the hook, and how far below that its middle hangs. */
const HOOK_TOP = 0.045
const DROP = 0.352

export interface Hanging {
  name: "tag" | "renter" | "key"
  pivot: Group
  side: number
  sideSpeed: number
  lean: number
  leanSpeed: number
  spin: number
  spinSpeed: number
  /** Where on the ring it hangs, as an angle from the bottom. */
  along: number
  alongSpeed: number
  depth: number
  /** What all of those go back to. */
  rest: { side: number; lean: number; spin: number; along: number; depth: number }
  /** Turned this much further around, for the back of the tag. */
  turned: number
  mass: number
  length: number
  /** How it turns around itself: the pull back, the drag, how much a jolt twists it, and how far it can go. */
  twist: { pull: number; drag: number; jolt: number; room: number }
  /** On its way from the button to the ring. */
  hop: { time: number; lasts: number; x: number; y: number } | null
}

/** Something a hand is holding, and the angle it's held at. */
export interface Hand {
  piece: Hanging
  side: number
  /** Pulled off the ring. */
  off: boolean
}

/** What makes everything swing: how the ring is being moved, and which way is down for it. */
export interface Pull {
  x: number
  z: number
  spin: number
  down: { side: number; lean: number }
}
export const NO_PULL: Pull = { x: 0, z: 0, spin: 0, down: { side: 0, lean: 0 } }

/** The same "random" swings every time. */
function createChance() {
  let seed = 7
  /** From -1 to 1. */
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
}

export function createLandlordKeys(materials: Materials, tag: Object3D) {
  const chance = createChance()
  /** Everything on the hook. */
  const core = new Group()
  const ring = createSplitRing(materials, 0.028)
  ring.name = "ring"
  core.add(ring)
  const swing = { side: 0, sideSpeed: 0, spin: 0, spinSpeed: 0 }

  const hangUp = (name: Hanging["name"], object: Object3D, given: Partial<Hanging>): Hanging => {
    const pivot = new Group()
    pivot.name = name
    pivot.add(object)
    core.add(pivot)
    return {
      name,
      pivot,
      side: 0,
      sideSpeed: 0,
      lean: 0,
      leanSpeed: 0,
      spin: 0,
      spinSpeed: 0,
      along: 0,
      alongSpeed: 0,
      depth: 0,
      rest: { side: 0, lean: 0, spin: 0, along: 0, depth: 0 },
      turned: 0,
      mass: 1,
      length: 1.74,
      twist: { pull: 11, drag: 2.3, jolt: 0.3, room: 0.36 },
      hop: null,
      ...given,
    }
  }
  const rentTag = hangUp("tag", tag, { length: 1.02, mass: 1.15, twist: { pull: 15, drag: 2.3, jolt: 0.8, room: 0.42 } })
  const pieces: Hanging[] = [rentTag]
  const keys = () => pieces.filter((piece) => piece !== rentTag)
  const renter = () => pieces.find(({ name }) => name === "renter") ?? null

  /**
   * Where each piece wants to hang: the tag to the left and in front, the keys fanned to the right.
   * More keys make a wider, even fan behind the tag. The renter's own hangs in front, on the side of the card.
   */
  const spread = () => {
    const fan = keys().toSorted((a, b) => Number(b.name === "renter") - Number(a.name === "renter"))
    const count = fan.length
    const many = clamp((count - 3) / 5)
    const from = lerp(count < 3 ? 0 : -0.14, -0.58, many)
    const to = count < 2 ? 0.26 : lerp(count < 3 ? 0.4 : 0.52, 0.84, many)
    rentTag.rest = { side: count ? lerp(-0.29, -0.14, many) : 0, along: count ? lerp(-0.86, -0.3, many) : 0, depth: 0.3, lean: 0, spin: 0 }
    const slots = fan.map((_, index) => index)
    const renters = count < 4 ? count - 1 : count - 2
    const order = renter() ? [renters, ...slots.filter((slot) => slot !== renters)] : slots
    fan.forEach((key, index) => {
      const share = count < 2 ? 1 : order[index] / (count - 1)
      const isRenters = key.name === "renter"
      const side = lerp(from, to, share)
      key.rest = {
        side: isRenters ? min(0.3, side) : side,
        along: lerp(from * 1.2, to * 1.45, share),
        depth: isRenters ? 0.07 : -(index - 1) * (count > 5 ? 0.034 : 0.05),
        lean: 0.015 + (index % 3) * 0.018,
        spin: isRenters ? -0.12 : [0.16, -0.2, 0.1, -0.12][index % 4],
      }
    })
  }

  /** Where a piece hangs from the ring. */
  const spot = (piece: Hanging, into = new Vector3()) => {
    const angle = piece.along + swing.side * 0.7
    return into.set(sin(swing.side) * DROP + sin(angle) * RING_RADIUS, HOOK_TOP - cos(swing.side) * DROP - cos(angle) * RING_RADIUS, piece.depth)
  }

  /** From the button up, over in an arc, and onto the ring. */
  const hopping = (piece: Hanging, { time, lasts, x, y }: NonNullable<Hanging["hop"]>) => {
    const share = clamp(time / lasts)
    const along = smooth(share) * 0.55 + (1 - (1 - share) ** 2.2) * 0.45
    const arc = sin(PI * share)
    const { position, rotation, scale } = piece.pivot
    // Behind the others until the last moment, so it doesn't pass through them.
    const behind = min(position.z, -0.02)
    position.set(
      lerp(x, position.x, along),
      lerp(y, position.y, along) + arc * 0.75,
      lerp(0.4, behind, clamp(along * 1.7)) + sin(PI * min(1, share * 2)) * 0.9 + (position.z - behind) * clamp(share * 4 - 3),
    )
    rotation.set(-lerp(-0.5, piece.rest.lean, along) - arc * 0.5, lerp(-7.2 + piece.rest.spin, piece.rest.spin, along), lerp(2.2, piece.rest.side + 0.5, along), "ZXY")
    scale.setScalar(lerp(0.3, 1, clamp(share * 1.7)))
  }

  const wallTip = 0.06

  return {
    core,
    pieces,
    rentTag,
    swing,
    keys,
    renter,
    spread,
    spot,
    hangUp,
    chance,

    /** Everything where it hangs when nothing moves. */
    settle: () => {
      Object.assign(swing, { side: 0, sideSpeed: 0, spin: 0, spinSpeed: 0 })
      for (const piece of pieces) {
        const { side, lean, spin, along, depth } = piece.rest
        Object.assign(piece, { side, lean, spin: spin + piece.turned, along, depth, sideSpeed: 0, leanSpeed: 0, spinSpeed: 0, alongSpeed: 0, hop: null })
      }
    },

    knock: (strength: number, direction: number) => {
      swing.sideSpeed += 1.5 * strength * direction
      for (const piece of pieces) {
        if (piece.hop) continue
        piece.sideSpeed += ((direction * 1.3 + chance() * 1.1) * strength) / piece.mass
        piece.leanSpeed += (0.9 + chance() * 0.8) * strength
        piece.spinSpeed += (direction * 1.4 + chance() * 2) * strength * (piece === rentTag ? 1.8 : 1)
      }
    },

    /** One frame of swinging. `landed`: the ring is on its hook, in front of the wall. Gives back how much swing is left. */
    step: (seconds: number, pull: Pull, landed: boolean, hand: Hand | null) => {
      const hanging = pieces.filter(({ hop }) => !hop).toSorted((a, b) => a.rest.side - b.rest.side)
      const steps = max(4, ceil(seconds / 0.0085))
      const each = seconds / steps
      const speeds = [swing.sideSpeed, ...hanging.map(({ sideSpeed }) => sideSpeed)]
      for (let step = 0; step < steps; step++) {
        const weight = hanging.reduce((sum, piece) => sum + piece.mass * (piece.side - swing.side - piece.rest.side * 0.5), 0)
        const ringPush = -32 * sin(swing.side) - 2.6 * swing.sideSpeed - pull.x * 0.8 + weight * 1.6
        swing.sideSpeed += ringPush * each
        swing.side = clamp(swing.side + swing.sideSpeed * each, -0.7, 0.7)
        swing.spinSpeed += (-30 * swing.spin - 3.4 * swing.spinSpeed + pull.spin * 0.4) * each
        swing.spin += swing.spinSpeed * each
        const jolt = pull.x + ringPush * 0.6

        for (const piece of hanging) {
          const { rest, twist, mass, length } = piece
          const gravity = 62 / length
          const lever = length * 0.66
          let toSide = -gravity * sin(piece.side - rest.side - pull.down.side) - 1.75 * piece.sideSpeed - (jolt / lever) * cos(piece.side)
          let toYou = -gravity * 1.15 * sin(piece.lean - rest.lean - pull.down.lean) - 2.1 * piece.leanSpeed + (pull.z / lever) * 0.8
          if (hand?.piece === piece && !hand.off) {
            toSide += (hand.side - piece.side) * 340 - piece.sideSpeed * 26
            toYou += (0.16 - piece.lean) * 60
          }
          piece.sideSpeed += toSide * each
          piece.leanSpeed += toYou * each
          piece.spinSpeed +=
            (-twist.pull * (piece.spin - rest.spin - piece.turned) - twist.drag * piece.spinSpeed - (jolt * twist.jolt) / mass + pull.spin * 0.5) * each
          piece.alongSpeed += ((rest.along - piece.along) * 90 - piece.alongSpeed * 15) * each
          piece.side = clamp(piece.side + piece.sideSpeed * each, -1.7, 1.7)
          piece.lean = clamp(piece.lean + piece.leanSpeed * each, -1, 1.2)
          piece.spin += piece.spinSpeed * each
          piece.along += piece.alongSpeed * each
          // While the tag turns over it needs more room in front of the keys.
          const room = piece === rentTag ? min(1, abs(sin(piece.spin))) * 0.5 : 0
          piece.depth += (rest.depth + room - piece.depth) * min(1, each * 26)

          if (landed && !piece.turned && abs(piece.spin - rest.spin) > twist.room) {
            piece.spin = rest.spin + sign(piece.spin - rest.spin) * twist.room
            if (piece.spinSpeed * (piece.spin - rest.spin) > 0) piece.spinSpeed *= -0.3
          }
          // The wall is there: a key that swings back taps it.
          if (landed && HOOK_DEPTH + piece.depth + sin(piece.lean) * length < wallTip) {
            piece.lean = asin(clamp((wallTip - HOOK_DEPTH - piece.depth) / length, -1, 1))
            if (piece.leanSpeed < 0) piece.leanSpeed *= -0.34
          }
        }
        // Neighbours touch before they pass through each other.
        for (let i = 1; i < hanging.length; i++) {
          const [a, b] = [hanging[i - 1], hanging[i]]
          const apart = b.side - a.side - (b.rest.side - a.rest.side) * 0.5
          if (apart >= 0) continue
          const push = -apart * 300 + max(0, a.sideSpeed - b.sideSpeed) * 9
          a.sideSpeed -= (push * each) / a.mass
          b.sideSpeed += (push * each) / b.mass
        }
      }
      // At the end of a swing it stands still for a moment, but it's still being pulled back. Halfway in it hangs at an angle, and that isn't swinging.
      const pulledBack = (speed: number, index: number) => abs(speed - speeds[index]) / max(0.001, seconds)
      return hanging.reduce(
        (sum, piece, index) =>
          sum +
          abs(piece.sideSpeed) +
          abs(piece.leanSpeed) +
          abs(piece.spinSpeed) * 0.5 +
          (pulledBack(piece.sideSpeed, index + 1) * piece.length) / 100 +
          abs(piece.along - piece.rest.along),
        abs(swing.sideSpeed) + pulledBack(swing.sideSpeed, 0) / 32 + abs(swing.spinSpeed),
      )
    },

    /** Moves the models to the angles worked out for them. */
    pose: () => {
      ring.position.set(sin(swing.side) * DROP, HOOK_TOP - cos(swing.side) * DROP, 0)
      ring.rotation.set(0, 0.1 + swing.spin, swing.side)
      for (const piece of pieces) {
        spot(piece, piece.pivot.position)
        piece.pivot.rotation.set(-piece.lean, piece.spin, piece.side, "ZXY")
        piece.pivot.scale.setScalar(1)
        if (piece.hop) hopping(piece, piece.hop)
      }
    },
  }
}
