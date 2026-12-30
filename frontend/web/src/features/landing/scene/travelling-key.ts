import { Euler, Group, type Object3D, Quaternion, Vector3 } from "three"
import { INK } from "./materials"
import { abs, clamp, closing, lerp, max, PI, round, sin, smooth } from "./maths"
import { pictureOf } from "./picture"
import type { Box, Stage } from "./stage"

/** Where the key is, or would be: the hole it hangs by, in the window. */
export interface Pose {
  x: number
  y: number
  z: number
  /** Pixels for each key unit. */
  unit: number
  turn: Quaternion
  /** The size of the little ring it hangs from. None of it below zero. */
  ring?: number
  shade: number
  /** How far behind the page its shadow falls. */
  wall: number
  onYellow?: boolean
}

export interface Stop {
  /** Whether this part of the page is there, and has room for the key. If not, the key goes past it. */
  here?: () => boolean
  pose: () => Pose
  /** How far the scroll has brought the key here from the stop before, from 0 to 1. */
  arrived: () => number
  /** How far it swings out on the way, in pixels, and how often it turns around. */
  way?: { x?: number; y?: number; z?: number; turns?: number }
  /** Something other than the scroll is moving it here. */
  moving?: () => boolean
}

export const turned = (x: number, y: number, z: number) => new Quaternion().setFromEuler(new Euler(x, y, z, "ZYX"))

/** Where something is in the window, once the scene has placed it. */
export function poseOf(object: Object3D, stage: Stage) {
  object.updateWorldMatrix(true, true)
  const [position, turn, scale] = [new Vector3(), new Quaternion(), new Vector3()]
  object.matrixWorld.decompose(position, turn, scale)
  return { ...stage.onScreen(position), z: position.z, turn, unit: scale.x }
}

function blend(from: Pose, to: Pose, share: number, { x = 0, y = 0, z = 0, turns = 0 }: NonNullable<Stop["way"]> = {}): Pose {
  if (share <= 0) return from
  if (share >= 1) return to
  const along = smooth(share)
  const out = sin(PI * along)
  const turn = from.turn.clone().slerp(to.turn, along)
  if (turns) turn.multiply(turned(0, turns * 2 * PI * along, 0))
  return {
    x: lerp(from.x, to.x, along) + out * x,
    y: lerp(from.y, to.y, along) + out * y,
    z: lerp(from.z, to.z, along) + out * z,
    unit: Math.exp(lerp(Math.log(from.unit), Math.log(to.unit), along)),
    turn,
    ring: lerp(from.ring ?? 0, to.ring ?? 0, along),
    shade: lerp(from.shade, to.shade, along),
    wall: lerp(from.wall, to.wall, along),
    onYellow: along > 0.5 ? to.onYellow : from.onYellow,
  }
}

/** How quickly the key follows the scroll. */
const FOLLOWS = 9
/** Larger than this, in pixels for each key unit, it needs the larger canvas. */
const LARGE = 74

/**
 * The renter's key on its way down the page, in a small canvas that moves with it. Between two stops
 * it goes as far as the page is scrolled, never by itself.
 */
export function createTraveller(stage: Stage, key: Object3D, ring: Object3D, stops: Stop[]) {
  const group = new Group()
  group.name = "travelling key"
  group.add(key, ring)
  ring.position.y = 0.3
  ring.rotation.y = 0.9
  stage.add(group)

  let canvas: HTMLCanvasElement | null = null
  let shown = false
  let started = false
  let pose: Pose | null = null
  const box: Box = { left: 0, top: 0, right: 0, bottom: 0 }
  /** How far it has come to each stop. The first is where it starts. */
  const arrivals = stops.map(() => 0)

  const show = (on: boolean) => {
    if (on === shown || !canvas) return
    shown = on
    canvas.style.visibility = on ? "visible" : "hidden"
  }

  const draw = (at: Pose) => {
    if (!canvas) return
    canvas.toggleAttribute("data-large", at.unit > LARGE)
    const middle = new Vector3(0, -1.05, 0).applyQuaternion(at.turn)
    const [x, y] = [at.x + middle.x * at.unit, at.y - middle.y * at.unit]
    const [width, height] = [canvas.offsetWidth, canvas.offsetHeight]
    const ratio = stage.pixelRatio()
    box.left = round((x - width / 2) * ratio) / ratio
    box.top = round((y - height / 2) * ratio) / ratio
    box.right = box.left + width
    box.bottom = box.top + height
    const visible = box.bottom > 0 && box.top < stage.size.height && box.right > 0 && box.left < stage.size.width
    show(visible)
    if (!visible) return
    canvas.style.transform = `translate(${box.left}px,${box.top}px)`
    group.position.copy(stage.at(at.x, at.y, at.z))
    group.quaternion.copy(at.turn)
    group.scale.setScalar(at.unit)
    ring.visible = (at.ring ?? 0) > 0.05
    ring.scale.setScalar(max(0.01, at.ring ?? 0))
    stage.draw({
      box,
      groups: [group],
      centre: stage.at(x, y),
      reach: at.unit * 2.3 + 30,
      wallZ: at.wall,
      shade: max(0, at.shade),
      softness: 8,
      shadowColour: at.onYellow ? undefined : INK,
      paint: pictureOf(canvas).paint,
    })
  }

  const isHere = (index: number) => stops[index].here?.() ?? true
  /** The stop it's at, or on its way to. */
  const heading = () => max(0, arrivals.findLastIndex((share, index) => index > 0 && share > 0 && isHere(index)))
  /** Where it is, as far as it has come. */
  const where = () => {
    const to = heading()
    if (arrivals[to] >= 1 || !to) return stops[to].pose()
    let from = to - 1
    while (from > 0 && !isHere(from)) from--
    return blend(stops[from].pose(), stops[to].pose(), arrivals[to], stops[to].way)
  }
  const outOfSight = () => {
    const { x, y, unit } = where()
    const reach = unit * 3
    return y < -reach || y > stage.size.height + reach || x < -reach || x > stage.size.width + reach
  }

  return {
    arrivals,
    box,
    pose: () => pose,
    /** The stop it has arrived at, or null between two. */
    at: () => {
      const index = heading()
      return !index || arrivals[index] >= 1 ? index : null
    },
    drawOn: (next: HTMLCanvasElement | null) => {
      if (next === canvas) return
      canvas = next
      shown = false
      if (canvas) canvas.style.visibility = "hidden"
    },
    hide: () => show(false),
    /** Works out how far it has come. True while it's still catching up with the scroll. */
    follow: (seconds: number) => {
      const wanted = stops.map(({ arrived }, index) => (index ? clamp(arrived()) : 0))
      if (stage.still) {
        wanted.forEach((to, index) => (arrivals[index] = to >= 0.5 ? 1 : 0))
        return false
      }
      const near = (to: number, index: number) => abs(to - arrivals[index]) <= 0.0005
      // After a long jump it would come from somewhere outside the window. Nobody sees that, so it's already there.
      if (wanted.every(near) || !started || outOfSight()) {
        wanted.forEach((to, index) => (arrivals[index] = to))
        started = true
        return false
      }
      const share = closing(seconds, FOLLOWS)
      wanted.forEach((to, index) => (arrivals[index] = near(to, index) ? to : lerp(arrivals[index], to, share)))
      return true
    },
    /** Moves it there and draws it. True while something else is moving it. */
    step: (hidden: boolean) => {
      const to = heading()
      if (!to || hidden) {
        pose = null
        show(false)
        return false
      }
      pose = where()
      draw(pose)
      return stops[to].moving?.() ?? false
    },
  }
}
