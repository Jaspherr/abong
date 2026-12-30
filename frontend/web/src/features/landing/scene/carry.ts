import { type Group, Matrix4, Vector3 } from "three"
import type { KeySet, Piece } from "./keyring"
import { createLayer } from "./layer"
import { abs, ceil, clamp, closing, cos, hypot, inSteps, lerp, max, min, sin, smooth } from "./maths"
import { DISTANCE_TO, enclosingPoints, type PieceName, UNCUT } from "./outlines"
import { type Box, type Stage, SUN } from "./stage"
import { createSwing, type Grip, gripOn } from "./swing"

/*
 * The keys as something you can pick up. Two see-through layers cover the hero: the shadow lies on
 * the page, under the words, and the keys are on a layer of their own that comes to the front only
 * while they're away from their place. Lengths are in key units unless they say pixels.
 */

/** How far the keys come off the page while they're held. */
const LIFT = 0.5
/** The fastest they can be thrown, in pixels a second. */
const TOP_SPEED = 2400
/** The two sides of the page they lean against while still. */
const LEAN = { x: -0.2, y: 0.24 }

export interface Home {
  /** Where the ring lies, in pixels in the window. */
  x: number
  y: number
  /** How many pixels one key unit is. */
  unit: number
}

/** How far the keys still are from their place while they fly in. */
export interface Flight {
  x: number
  y: number
  z: number
  turnX: number
  turnY: number
  turnZ: number
}

export interface Spot {
  piece: Piece<PieceName> | null
  x: number
  y: number
}

interface CarryOptions {
  set: KeySet<PieceName>
  root: Group
  /** The layer for the shadow and the one for the keys. Both cover the hero; the shadow's goes on a little below it. */
  shadowCanvas: HTMLCanvasElement
  keysCanvas: HTMLCanvasElement
  home: () => Home
  flight: Flight
  /** The middle of the set where it lies, from the ring. */
  middle: { x: number; y: number }
  canHold: () => boolean
}

/** The keys in someone's hand. */
interface Hold extends Grip {
  pointer: number
  /** The point they took hold of, on the piece itself. */
  point: Vector3
  /** Where the pointer is, in pixels in the window, and where that point has got to. */
  toX: number
  toY: number
  x: number
  y: number
}

export type Carry = ReturnType<typeof createCarry>

const emptyBox = (): Box => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity })
const include = (box: Box, { x, y }: { x: number; y: number }) => {
  box.left = min(box.left, x)
  box.right = max(box.right, x)
  box.top = min(box.top, y)
  box.bottom = max(box.bottom, y)
}

export function createCarry(stage: Stage, { set, root, shadowCanvas, keysCanvas, home, flight, middle, canHold }: CarryOptions) {
  const swing = createSwing(set)
  const keysLayer = createLayer(stage, keysCanvas)
  const shadowLayer = createLayer(stage, shadowCanvas)
  const enclosing = set.pieces.map((piece) => ({ piece, points: enclosingPoints(piece.pivot, piece.name === "steel" ? UNCUT : []) }))
  const ringPoints = enclosingPoints(set.ring)

  /** How far the set is from its place, in pixels, and how fast it's going. */
  const away = { x: 0, y: 0, vx: 0, vy: 0 }
  /** Pushed by this much so nothing sticks out of the hero while it lies still. */
  const nudge = { x: 0, y: 0 }
  let lift = 0
  let liftSpeed = 0
  /** Let go: how much longer the keys carry on, and how long they've been on their way back. */
  let carriesOn = 0
  let returning = 0
  let inFront = false
  let hold: Hold | null = null
  let unit = 100

  let keysBox = emptyBox()
  let shadowBox = emptyBox()
  const lookAt = new Vector3()
  let reach = 1
  let wallZ = -60
  /** How far the set sticks out on each side of its ring, in pixels. */
  const extent: Box & { known: boolean } = { left: -1, right: 1, top: -1, bottom: 1, known: false }
  let drawnAt: { x: number; y: number } | null = null
  let scrolledTo = window.scrollY

  const point = new Vector3()
  const other = new Vector3()
  const intoPiece = new Matrix4()

  const bringForward = (on: boolean) => {
    inFront = on
    keysCanvas.toggleAttribute("data-carried", on)
  }

  /* ---------- where everything is ---------- */

  const place = () => {
    const at = home()
    unit = at.unit
    root.scale.setScalar(unit)
    root.rotation.set(LEAN.x + flight.turnX, LEAN.y + flight.turnY, flight.turnZ)
    root.position.copy(stage.at(at.x + flight.x + away.x + nudge.x, at.y + flight.y + away.y + nudge.y, flight.z + lift * LIFT * unit))
  }

  /** The room the keys and their shadow take up in the window, and how far the light has to reach. */
  const measure = () => {
    root.updateMatrixWorld(true)
    let lowest = 0
    for (const { piece, points } of enclosing) {
      for (const corner of points) lowest = min(lowest, point.copy(corner).applyMatrix4(piece.pivot.matrixWorld).z)
    }
    // No key may sink into the page. The page gives way a little instead, so a shadow never disappears under a tip.
    wallZ = min(-unit * 0.62, lowest - unit * 0.09)

    keysBox = emptyBox()
    shadowBox = emptyBox()
    const lit: Vector3[] = []
    const low = new Vector3(Infinity, Infinity, Infinity)
    const high = new Vector3(-Infinity, -Infinity, -Infinity)
    const cover = (corner: Vector3, matrix: Matrix4) => {
      const inPage = corner.clone().applyMatrix4(matrix)
      lit.push(inPage)
      low.min(inPage)
      high.max(inPage)
      include(keysBox, stage.onScreen(inPage))
      const above = inPage.z - wallZ
      include(shadowBox, stage.onScreen(other.set(inPage.x - SUN.x * above, inPage.y - SUN.y * above, wallZ)))
    }
    for (const { piece, points } of enclosing) for (const corner of points) cover(corner, piece.pivot.matrixWorld)
    for (const corner of ringPoints) cover(corner, set.ring.matrixWorld)

    // At rest the light looks at one fixed place. The further the keys are lifted, the more it follows their middle.
    const follow = clamp(max(lift, abs(flight.z) / (unit * 0.4), hypot(away.x, away.y) / unit))
    const centre = low.add(high).multiplyScalar(0.5)
    const height = centre.z * follow
    lookAt.set(
      lerp(root.position.x + middle.x * unit, centre.x, follow) - SUN.x * height,
      lerp(root.position.y - middle.y * unit, centre.y, follow) - SUN.y * height,
      0,
    )
    const furthest = lit.reduce((far, { x, y, z }) => max(far, hypot(x + SUN.x * z - lookAt.x, y + SUN.y * z - lookAt.y)), 0)
    reach = max(2.6 * unit, furthest + 0.14 * unit)
  }

  /** The hero, or the part of it in the window. */
  const heroEdges = (visibleOnly: boolean) => {
    const { left, right, top, bottom } = keysCanvas.getBoundingClientRect()
    return visibleOnly ? { left, right, top: max(0, top), bottom: min(stage.size.height, bottom) } : { left, right, top, bottom }
  }

  /** Nothing may cross the edge of the hero, not even a tip that the tilt pushes out: the set gives way by exactly that much. */
  const keepWhole = () => {
    nudge.x = nudge.y = 0
    place()
    measure()
    if (stage.still) return
    const settled = hold ? 1 : clamp(1 - (abs(flight.x) + abs(flight.y)) / 60)
    if (!settled) return
    const { left, right, top, bottom } = heroEdges(hold !== null)
    const room = 3
    const by = (low: number, high: number, from: number, to: number) => (to - from > high - low ? 0 : from < low ? low - from : to > high ? high - to : 0)
    const x = by(left + room, right - room, keysBox.left, keysBox.right)
    const y = by(top + room, bottom - room, keysBox.top, keysBox.bottom)
    if (!x && !y) return
    if (hold) {
      away.x += x
      away.y += y
    } else {
      nudge.x = x * settled
      nudge.y = y * settled
    }
    place()
    measure()
  }

  const draw = () => {
    keepWhole()
    const raised = clamp(lift)
    const light = { centre: lookAt, reach, wallZ, softness: lerp(11, 21, raised) }
    keysLayer.fit(keysBox, 6)
    shadowLayer.fit(shadowBox, 16 + 0.16 * unit * (1 + raised))
    if (!stage.draw({ ...light, box: keysLayer.box, groups: [root], shade: 0, paint: keysLayer.paint })) {
      keysLayer.wipe()
      return
    }
    const shadow = { ...light, box: shadowLayer.box, groups: [], shade: lerp(0.3, 0.21, raised), reuseShadows: true, plain: true, paint: shadowLayer.paint }
    if (!stage.draw(shadow)) shadowLayer.wipe()
    const { x, y } = home()
    drawnAt = { x: x + flight.x + away.x + nudge.x, y: y + flight.y + away.y + nudge.y }
  }

  /* ---------- the hand ---------- */

  /**
   * What is under this place in the window: something you can see, front first, and then whatever is
   * within `slack` pixels, so the thin ring is easy to catch.
   */
  const find = (x: number, y: number, slack: number): Spot | null => {
    const onPage = stage.at(x, y)
    const reached: (Spot & { distance: number; z: number })[] = []
    const look = (piece: Piece<PieceName> | null, matrix: Matrix4, distanceTo: (x: number, y: number) => number) => {
      intoPiece.copy(matrix).invert()
      const eye = point.set(0, 0, stage.size.distance).applyMatrix4(intoPiece)
      const ray = other.copy(onPage).applyMatrix4(intoPiece).sub(eye)
      if (abs(ray.z) < 1e-6) return
      eye.addScaledVector(ray, -eye.z / ray.z)
      const spot = { piece, x: eye.x, y: eye.y }
      const distance = distanceTo(spot.x, spot.y)
      if (distance <= slack / unit) reached.push({ ...spot, distance, z: eye.applyMatrix4(matrix).z })
    }
    for (const piece of set.pieces) look(piece, piece.pivot.matrixWorld, DISTANCE_TO[piece.name])
    look(null, set.tilt.matrixWorld, (x, y) => abs(hypot(x, y) - set.radius) - 0.035)
    const front = reached.filter(({ distance }) => distance <= 0).toSorted((a, b) => b.z - a.z)[0]
    return front ?? reached.toSorted((a, b) => a.distance - b.distance)[0] ?? null
  }

  const pickUp = ({ piece, x, y }: Spot, pointer: number, toX: number, toY: number) => {
    away.x += nudge.x
    away.y += nudge.y
    nudge.x = nudge.y = 0
    carriesOn = 0
    hold = { ...gripOn(piece, x, y), pointer, point: new Vector3(x, y, 0), toX, toY, x: toX, y: toY }
    bringForward(true)
    stage.kick()
  }

  const letGo = () => {
    if (!hold) return
    hold = null
    returning = 0
    if (stage.still) {
      Object.assign(away, { x: 0, y: 0, vx: 0, vy: 0 })
      bringForward(false)
      for (const canvas of [keysCanvas, shadowCanvas]) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" })
      stage.refresh()
      return
    }
    const speed = hypot(away.vx, away.vy)
    if (speed > TOP_SPEED) {
      away.vx *= TOP_SPEED / speed
      away.vy *= TOP_SPEED / speed
    }
    const distance = hypot(away.x, away.y)
    // Let go, they sink a little. The more swing is left in them, the later they head home.
    away.vy += min(1, distance / unit) * unit * 0.8
    carriesOn = distance < unit * 0.3 ? 0.05 : clamp(0.1 + speed / 5200 + swing.energy() * 0.035, 0.1, 0.46)
    stage.kick()
  }

  /** Keeps the whole set inside the hero, and inside what you can see of it while you hold it. */
  const keepInside = (at: Home, seconds: number) => {
    const from = drawnAt ?? at
    const now = { left: keysBox.left - from.x, right: keysBox.right - from.x, top: keysBox.top - from.y, bottom: keysBox.bottom - from.y }
    for (const side of ["left", "right", "top", "bottom"] as const) {
      const outward = side === "left" || side === "top" ? now[side] < extent[side] : now[side] > extent[side]
      const share = closing(seconds, outward ? 400 : 5)
      extent[side] = extent.known && abs(now[side] - extent[side]) < unit * 3 ? lerp(extent[side], now[side], share) : now[side]
    }
    extent.known = true

    const { left, right, top, bottom } = heroEdges(hold !== null)
    const room = 5
    // On the way back, its own place always counts as inside.
    const within = (value: number, low: number, high: number, place: number) => {
      if (!hold) [low, high] = [min(low, place), max(high, place)]
      return low > high ? (low + high) / 2 : clamp(value, low, high)
    }
    const [homeX, homeY] = [at.x + flight.x, at.y + flight.y]
    const [ringX, ringY] = [homeX + away.x, homeY + away.y]
    const x = within(ringX, left + room - extent.left, right - room - extent.right, homeX)
    const y = within(ringY, top + room - extent.top, bottom - room - extent.bottom, homeY)
    if (x !== ringX) {
      away.x += x - ringX
      if (!hold) away.vx *= -0.12
    }
    if (y !== ringY) {
      away.y += y - ringY
      if (!hold) away.vy *= -0.12
    }
  }

  /** The point you took hold of stays under your finger. */
  const follow = (held: Hold, at: Home, seconds: number) => {
    const share = stage.still ? 1 : closing(seconds, 46)
    held.x += (held.toX - held.x) * share
    held.y += (held.toY - held.y) * share
    place()
    root.position.set(0, 0, 0)
    root.updateMatrixWorld(true)
    if (held.piece) other.copy(held.point).applyMatrix4(held.piece.pivot.matrixWorld)
    else other.set(sin(held.angle) * held.distance, -cos(held.angle) * held.distance, 0).applyMatrix4(set.tilt.matrixWorld)
    const z = lift * LIFT * unit
    const target = stage.at(held.x, held.y, z + other.z)
    const { x, y } = stage.onScreen(point.set(target.x - other.x, target.y - other.y, z))
    away.x = x - at.x - flight.x
    away.y = y - at.y - flight.y
    keepInside(at, seconds)
  }

  return {
    find,
    pickUp,
    letGo,
    place,
    draw,
    held: () => hold,
    /** They're in front of the page: held, or on their way back. */
    inFront: () => inFront,

    /** One frame. True while anything still has to move. */
    step: (seconds: number, pointer: { x: number; y: number }, leaving: number) => {
      const at = home()
      unit = at.unit
      if (hold && !canHold()) letGo()
      if (stage.still) {
        set.settle()
        if (hold) follow(hold, at, seconds)
        return false
      }

      const distance = hypot(away.x, away.y) / unit
      const liftTo = hold || carriesOn > 0 ? 1 : clamp(distance / 1.1)
      const quickness = hold ? 15 : 9
      inSteps(seconds, (each) => {
        liftSpeed += ((liftTo - lift) * quickness * quickness - 2 * 0.95 * quickness * liftSpeed) * each
        lift += liftSpeed * each
      })
      if (lift < 0) {
        lift = 0
        liftSpeed = max(0, liftSpeed)
      }
      swing.step(seconds, { grip: hold, lift: clamp(lift), pointer, leaving, scrollSpeed: stage.scrollSpeed() })

      if (hold) {
        const before = { x: away.x, y: away.y }
        follow(hold, at, seconds)
        const share = closing(seconds, 26)
        away.vx = lerp(away.vx, (away.x - before.x) / max(seconds, 0.004), share)
        away.vy = lerp(away.vy, (away.y - before.y) / max(seconds, 0.004), share)
      } else if (away.x || away.y || away.vx || away.vy) {
        let pull = 0
        let drag = 4.6
        if (carriesOn > 0) carriesOn -= seconds
        else {
          returning += seconds
          const share = smooth(min(1, returning / 0.5))
          pull = 37 * share
          drag = lerp(4.6, 10.6, share)
        }
        const steps = max(2, ceil(seconds / 0.006))
        const each = seconds / steps
        for (let i = 0; i < steps; i++) {
          away.vx += (-pull * away.x - drag * away.vx) * each
          away.vy += (-pull * away.y - drag * away.vy) * each
          away.x += away.vx * each
          away.y += away.vy * each
        }
        keepInside(at, seconds)
        if (carriesOn <= 0 && hypot(away.x, away.y) < 0.25 && hypot(away.vx, away.vy) < 5) Object.assign(away, { x: 0, y: 0, vx: 0, vy: 0 })
      }
      if (inFront && !hold && carriesOn <= 0 && hypot(away.x, away.y) < unit * 0.05 && lift < 0.07) bringForward(false)

      const scrolled = window.scrollY - scrolledTo
      scrolledTo = window.scrollY
      swing.ringIsAt(seconds, (at.x + flight.x + away.x + nudge.x) / unit, -(at.y + flight.y + away.y + nudge.y + scrolled) / unit)
      return hold !== null || inFront || lift > 0.002 || hypot(away.vx, away.vy) > 1
    },
  }
}
