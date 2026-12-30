import { Matrix4, Mesh, type Object3D, Vector3 } from "three"
import { abs, cos, hypot, max, min, PI, sin } from "./maths"

/* Lengths are in key units, measured from where a piece hangs. */

export type PieceName = "brass" | "steel" | "tag"

const disc = (x: number, y: number, centreY: number, radius: number) => hypot(x, y - centreY) - radius
const slab = (x: number, y: number, centreX: number, centreY: number, halfWidth: number, halfHeight: number) => {
  const across = abs(x - centreX) - halfWidth
  const down = abs(y - centreY) - halfHeight
  return hypot(max(across, 0), max(down, 0)) + min(max(across, down), 0)
}

/** How far a point is from each piece, for the hand: negative inside, positive outside. */
export const DISTANCE_TO: Record<PieceName, (x: number, y: number) => number> = {
  brass: (x, y) => min(disc(x, y, -0.157, 0.425), slab(x, y, 0, -1.16, 0.15, 0.62), slab(x, y, 0.16, -1.17, 0.15, 0.19)),
  steel: (x, y) =>
    min(
      max(
        min(disc(x, y, -0.35, 0.545), slab(x, y, 0, -0.52, 0.545, 0.17)),
        // The arched hole.
        -min(disc(x, y, -0.14, 0.18), slab(x, y, 0, -0.22, 0.18, 0.08)),
      ),
      slab(x, y, 0, -1.76, 0.2, 0.9),
    ),
  tag: (x, y) => min(disc(x, y, -0.38, 0.43), slab(x, y, 0, -0.735, 0.43, 0.355), disc(x, y, 0, 0.12)),
}

/** The renter's key is cut while the sliders move, so its blade always counts at full width. */
export const UNCUT: [number, number][] = [
  [-0.2, -2.66],
  [0.2, -2.66],
  [-0.2, -0.95],
  [0.2, -0.95],
]

const DIRECTIONS = Array.from({ length: 32 }, (_, i) => ({ x: cos((i * PI) / 16), y: sin((i * PI) / 16) }))

/** Points that together enclose a model, read from the model itself, so nothing can stick out of them. */
export function enclosingPoints(model: Object3D, more: [number, number][] = []) {
  const furthest = DIRECTIONS.map(() => ({ reach: -Infinity, x: 0, y: 0 }))
  const include = (x: number, y: number) => {
    DIRECTIONS.forEach((direction, i) => {
      const reach = x * direction.x + y * direction.y
      if (reach > furthest[i].reach) furthest[i] = { reach, x, y }
    })
  }
  let [back, front] = [Infinity, -Infinity]
  const point = new Vector3()
  const intoModel = new Matrix4()
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return
    intoModel.identity()
    for (let node: Object3D | null = part; node && node !== model; node = node.parent) {
      node.updateMatrix()
      intoModel.premultiply(node.matrix)
    }
    const { position } = part.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(intoModel)
      include(point.x, point.y)
      back = min(back, point.z)
      front = max(front, point.z)
    }
  })
  for (const [x, y] of more) include(x, y)
  const corners = new Map(furthest.map(({ x, y }) => [`${x.toFixed(2)} ${y.toFixed(2)}`, { x, y }]))
  return [...corners.values()].flatMap(({ x, y }) => [new Vector3(x, y, back), new Vector3(x, y, front)])
}
