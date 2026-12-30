import {
  Curve,
  ExtrudeGeometry,
  type ExtrudeGeometryOptions,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Path,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three"
import { drawnTexture, type Materials, pillow, solid } from "./materials"
import { arch } from "./renter-key"
import { ceil, clamp, cos, max, PI, sin } from "./maths"

const extrude = (shape: Shape, depth: number, bevelSize: number, bevelThickness: number, bevelSegments: number, curveSegments: number) => {
  const options: ExtrudeGeometryOptions = { depth, bevelEnabled: true, bevelSize, bevelThickness, bevelSegments, curveSegments }
  return new ExtrudeGeometry(shape, options)
}

const circle = (y: number, radius: number) => {
  const path = new Path()
  path.absarc(0, y, radius, 0, PI * 2, true)
  return path
}

/** The plain key beside the renter's: a round bow and two teeth. Hangs from its own origin. */
export function createPlainKey({ brass }: Materials) {
  const shape = new Shape()
  shape.absarc(0, 0, 0.42, -PI / 2 + 0.28, PI * 1.5 - 0.28, false)
  for (const [x, y] of [
    [-0.13, -1.5],
    [0, -1.64],
    [0.13, -1.5],
    [0.13, -1.42],
    [0.28, -1.34],
    [0.13, -1.25],
    [0.13, -1.16],
    [0.32, -1.08],
    [0.13, -0.98],
    [0.13, -0.8],
  ])
    shape.lineTo(x, y)
  shape.closePath()
  shape.holes.push(circle(0.16, 0.13))
  const body = extrude(shape, 0.066, 0.017, 0.017, 4, 40)
  body.translate(0, -0.16, -0.033)
  pillow(body, 0.36, 0, -0.7, 0.22)

  const rim = new TorusGeometry(0.27, 0.014, 10, 60)
  rim.scale(1, 1, 0.9)
  rim.translate(0, -0.16, 0)
  const [front, back] = [new Mesh(rim, brass), new Mesh(rim, brass)]
  front.position.z = 0.05
  back.position.z = -0.05
  const key = new Group()
  key.add(new Mesh(body, brass), front, back)
  return solid(key)
}

/** The arch of the Kasya mark. */
export function markShape(scale: number) {
  const shape = new Shape()
  const point = (x: number, y: number) => [(x - 13) * scale, (15 - y) * scale] as const
  shape.moveTo(...point(0, 30))
  shape.lineTo(...point(0, 13))
  shape.absarc(0, 2 * scale, 13 * scale, PI, 0, true)
  shape.lineTo(...point(26, 30))
  shape.lineTo(...point(18, 30))
  shape.lineTo(...point(18, 14))
  shape.absarc(0, scale, 5 * scale, 0, PI, false)
  shape.lineTo(...point(8, 30))
  shape.closePath()
  return shape
}

/** The tag: an enamel doorway with the arch of the Kasya mark, and the name on its back. */
export function createDoorwayTag({ wire, enamel, logo }: Materials) {
  const [width, bottom, holeY] = [0.98, -1.34, -0.17]
  const plate = arch(new Shape(), width, 0, bottom, 0.16)
  plate.holes.push(circle(holeY, 0.075))
  const plateBody = extrude(plate, 0.07, 0.02, 0.02, 5, 48)
  plateBody.translate(0, 0, -0.035)
  pillow(plateBody, 0.25, 0, -0.67)

  const inlay = arch(new Shape(), width - 0.1, -0.05, bottom + 0.05, 0.12)
  inlay.holes.push(circle(holeY, 0.115))
  const inlayBody = extrude(inlay, 0.012, 0.01, 0.008, 3, 48)
  pillow(inlayBody, 0.2, 0, -0.67, 0.16)
  const [frontInlay, backInlay] = [new Mesh(inlayBody, enamel), new Mesh(inlayBody, enamel)]
  frontInlay.position.z = 0.052
  backInlay.rotation.y = PI
  backInlay.position.z = -0.052

  const markBody = extrude(markShape(0.0192), 0.02, 0.008, 0.009, 3, 40)
  pillow(markBody, 0.25)
  const mark = new Mesh(markBody, logo)
  mark.position.set(0, -0.79, 0.066)

  const name = drawnTexture(512, 512, (context) => {
    context.fillStyle = "#fff"
    context.textAlign = "center"
    context.font = '750 168px "Funnel Display Variable"'
    context.fillText("kasya", 256, 300)
  })
  name.colorSpace = SRGBColorSpace
  const nameOnBack = new Mesh(new PlaneGeometry(0.8, 0.8), new MeshStandardMaterial({ transparent: true, roughness: 0.5, map: name, color: logo.color }))
  nameOnBack.rotation.y = PI
  nameOnBack.position.set(0, -0.76, -0.074)

  const link = new Mesh(new TorusGeometry(0.14, 0.02, 10, 36), wire)
  link.rotation.y = PI / 2
  link.position.y = -0.04

  const doorway = new Group()
  doorway.add(new Mesh(plateBody, wire), frontInlay, backInlay, mark, nameOnBack)
  doorway.position.y = 0.05
  const tag = new Group()
  tag.add(doorway, link)
  solid(tag)
  nameOnBack.castShadow = false
  return tag
}

export const RING_RADIUS = 0.38
const WIRE_RADIUS = 0.026

/** Two turns of wire, lying one on the other. */
class Coil extends Curve<Vector3> {
  private readonly thickness: number

  constructor(thickness: number) {
    super()
    this.thickness = thickness
  }

  override getPoint(share: number, into = new Vector3()) {
    const turn = share * PI * 4 + 0.6
    return into.set(cos(turn) * RING_RADIUS, sin(turn) * RING_RADIUS, (share - 0.5) * this.thickness * 3.7)
  }
}

export function createSplitRing({ wire }: Materials, thickness = WIRE_RADIUS) {
  const coil = new Coil(thickness)
  const ring = new Group()
  ring.add(new Mesh(new TubeGeometry(coil, 220, thickness, 12, false), wire))
  const end = new SphereGeometry(thickness, 12, 8)
  for (const share of [0, 1]) {
    const cap = new Mesh(end, wire)
    cap.position.copy(coil.getPoint(share))
    ring.add(cap)
  }
  return solid(ring)
}

export type Turn = [forward: number, around: number, sideways: number]

/** Something hanging from the ring. */
export interface Piece<Name extends string = string> {
  name: Name
  pivot: Group
  /** Where on the ring it hangs, as an angle from the bottom. */
  at: number
  /** The angle it lies at when nothing moves it. */
  rest: Readonly<Turn>
  restAt: number
  /** In front of or behind the middle of the ring. */
  depth: number
  mass: number
  turn: Turn
  speed: Turn
}

type PieceOptions<Name extends string> = Pick<Piece<Name>, "name" | "at" | "rest" | "depth" | "mass"> & { object: Object3D }

/** A set of things on one ring. Each swings on its own spring. */
export class KeySet<Name extends string> {
  readonly radius = RING_RADIUS
  /** How hard each piece is pulled back to where it lies, and how quickly it stops swinging. */
  readonly stiffness: number
  readonly damping: number
  readonly root = new Group()
  /** Turns with the pointer and the scroll. Everything hangs in here. */
  readonly tilt = new Group()
  readonly ring: Group
  readonly pieces: Piece<Name>[]
  /** How far the whole set is tilted toward `leanTo`, and how fast. */
  lean = { x: 0, y: 0 }
  leanSpeed = { x: 0, y: 0 }
  leanTo = { x: 0, y: 0 }
  sway = 0
  swaySpeed = 0
  seconds = 0

  constructor(materials: Materials, pieces: PieceOptions<Name>[], { stiffness = 26, damping = 2 } = {}) {
    this.stiffness = stiffness
    this.damping = damping
    this.ring = createSplitRing(materials)
    // Named, so three.js developer tools and the tests can find them.
    this.ring.name = "ring"
    this.root.name = "key set"
    this.root.add(this.tilt)
    this.tilt.add(this.ring)
    this.pieces = pieces.map(({ object, ...piece }) => {
      const pivot = new Group()
      pivot.name = piece.name
      pivot.add(object)
      this.tilt.add(pivot)
      return { ...piece, pivot, restAt: piece.at, turn: [...piece.rest], speed: [0, 0, 0] }
    })
    this.pose()
  }

  /** Knocks everything on the ring, as brushing past it would. */
  knock(x: number, y: number, strength: number) {
    for (const { speed, mass } of this.pieces) {
      speed[2] += ((x * 2.2 + (Math.random() - 0.5) * 0.7) * strength) / mass
      speed[0] += (y * 1.6 + (Math.random() - 0.5) * 0.5) * strength
      speed[1] += (x * 2.6 + (Math.random() - 0.5) * 1.6) * strength
    }
    this.swaySpeed += x * 0.7 * strength
  }

  /** One frame of hanging on a peg, with the page pulling at it. */
  hang(seconds: number, pullX: number, pullY: number) {
    this.seconds += seconds
    const steps = max(2, ceil(seconds / 0.017))
    const each = seconds / steps
    for (let step = 0; step < steps; step++) {
      this.swaySpeed += (-this.stiffness * 0.8 * this.sway - 2.6 * this.swaySpeed + pullX * 0.6) * each
      this.sway += this.swaySpeed * each
      for (const { turn, speed, rest, mass, at, depth } of this.pieces) {
        const phase = at * 7 + depth * 9
        const drift = [sin(this.seconds * 0.9 + phase) * 0.018, sin(this.seconds * 0.62 + phase * 1.7) * 0.075, sin(this.seconds * 0.74 + phase * 0.6) * 0.02]
        const push = [pullY * 1.1, pullX * 1.2, pullX]
        for (let axis = 0; axis < 3; axis++) {
          const pullBack = ((this.stiffness * [1.1, 0.42, 1][axis]) / mass) * (turn[axis] - rest[axis] - drift[axis])
          speed[axis] += (push[axis] / mass - pullBack - this.damping * [1, 0.8, 1][axis] * speed[axis]) * each
          turn[axis] = clamp(turn[axis] + speed[axis] * each, rest[axis] - 1.5, rest[axis] + 1.5)
        }
      }
    }
    this.pose()
  }

  /** Puts everything back exactly where it lies. */
  settle() {
    for (const piece of this.pieces) piece.turn = [...piece.rest]
    this.pose()
  }

  /** Moves the models to the angles worked out for them. */
  pose() {
    this.tilt.rotation.set(this.lean.x, this.lean.y, this.sway)
    for (const { pivot, at, depth, turn } of this.pieces) {
      const angle = -PI / 2 + at
      pivot.position.set(cos(angle) * RING_RADIUS, sin(angle) * RING_RADIUS + 0.02, depth)
      pivot.rotation.set(...turn, "ZXY")
    }
  }
}
