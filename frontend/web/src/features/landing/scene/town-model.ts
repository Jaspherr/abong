import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShapeUtils,
  Vector2,
} from "three"
import type { TownStreets } from "@/services"
import { INK } from "./materials"
import { ceil, clamp, cos, floor, hypot, max, min, PI, sin } from "./maths"
import type { Stage } from "./stage"

/* The real streets around a school as a round model table, from OpenStreetMap. Lengths are in metres. */

/** How far the model reaches from its middle. */
export const TABLE_REACH = 620
/** Buildings go up in rings, from the middle outwards. */
const RINGS = 6
/** The buildings around the school are dark. */
const SCHOOL_GROUNDS = 62
const LOWEST_BUILDING = 5
/** A little taller than they are, so a low town still reads as one. */
const TALLER = 1.25
/** How wide each road is drawn. Bigger roads have higher numbers in the file. */
const ROAD_WIDTHS: Record<number, number> = { 0: 6, 1: 9, 2: 13, 3: 17 }
const DASHES = 72

const easeOut = (share: number) => 1 - (1 - share) ** 4
/** Goes a little too high and settles. */
const easeOutBack = (share: number) => 1 + 2.1 * (share - 1) ** 3 + 1.1 * (share - 1) ** 2

class Surface {
  readonly positions: number[] = []
  readonly normals: number[] = []

  private corner(x: number, y: number, z: number, normal: [number, number, number]) {
    this.positions.push(x, y, z)
    this.normals.push(...normal)
  }
  wall(a: Vector2, b: Vector2, height: number) {
    const [x, z] = [b.y - a.y, a.x - b.x]
    const length = hypot(x, z) || 1
    const normal: [number, number, number] = [x / length, 0, z / length]
    for (const [at, y] of [
      [a, 0],
      [a, height],
      [b, 0],
      [b, 0],
      [a, height],
      [b, height],
    ] as const)
      this.corner(at.x, y, at.y, normal)
  }
  /** A flat shape at one height, facing up. */
  flat(outline: Vector2[], y: number) {
    for (const [a, b, c] of ShapeUtils.triangulateShape(outline, [])) for (const point of [a, c, b]) this.corner(outline[point].x, y, outline[point].y, [0, 1, 0])
  }
  strip(from: Vector2, to: Vector2, width: number, y: number) {
    const length = hypot(to.x - from.x, to.y - from.y)
    if (length < 0.5) return
    const across = new Vector2(-(to.y - from.y), to.x - from.x).multiplyScalar(width / 2 / length)
    const [a, b, c, d] = [from.clone().add(across), to.clone().add(across), from.clone().sub(across), to.clone().sub(across)]
    for (const { x, y: z } of [a, b, c, c, b, d]) this.corner(x, y, z, [0, 1, 0])
  }
  mesh(material: Material, throwsShadow: boolean) {
    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normals, 3))
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = throwsShadow
    mesh.receiveShadow = true
    return mesh
  }
}

const pointsOf = (line: readonly number[], middle: { x: number; y: number }) =>
  Array.from({ length: floor(line.length / 2) }, (_, i) => new Vector2(line[i * 2] - middle.x, line[i * 2 + 1] - middle.y))
const anticlockwise = (outline: Vector2[]) => (ShapeUtils.isClockWise(outline) ? outline.toReversed() : outline)

/** Builds it in small steps: the largest town has 1,600 buildings. */
export async function createTown(
  stage: Stage,
  { town, middle, fiveMinutes }: { town: TownStreets; middle: { x: number; y: number }; fiveMinutes: number },
  step: <T>(build: () => T) => Promise<T>,
) {
  const model = new Group()
  model.name = "streets"
  const paint = (color: number | string, roughness: number) => stage.inWhiteRoom(new MeshStandardMaterial({ color, roughness }), 0.42)
  const white = paint(0xfbfaf7, 0.88)
  const ink = paint(INK, 0.6)
  const asphalt = paint(0xf6f7f9, 0.95)
  const water = paint(0xa9cfe6, 0.8)
  const ground = paint(0xc3c9d4, 0.95)
  const rim = paint(INK, 0.5)
  const dashed = new MeshBasicMaterial({ color: INK })
  asphalt.side = water.side = DoubleSide
  const materials = [white, ink, asphalt, water, ground, rim, dashed]

  const table = new Mesh(new CylinderGeometry(TABLE_REACH, TABLE_REACH, 14, 128), ground)
  table.position.y = -7.6
  table.receiveShadow = true
  const lip = new Mesh(new CylinderGeometry(TABLE_REACH + 5, TABLE_REACH + 5, 10, 128), rim)
  lip.position.y = -14
  lip.castShadow = true
  model.add(table, lip)

  /* ---------- buildings ---------- */
  const rings = Array.from({ length: RINGS }, () => new Surface())
  const school = new Surface()
  const AT_ONCE = 250
  for (let first = 0; first < town.buildings.length; first += AT_ONCE)
    await step(() => {
      for (const { height, outline } of town.buildings.slice(first, first + AT_ONCE)) {
        const corners = pointsOf(outline, middle)
        if (corners.length < 3 || corners.some(({ x, y }) => hypot(x, y) > TABLE_REACH - 6)) continue
        const from = hypot(corners.reduce((sum, { x }) => sum + x, 0), corners.reduce((sum, { y }) => sum + y, 0)) / corners.length
        const into = from < SCHOOL_GROUNDS ? school : rings[min(RINGS - 1, floor((from / TABLE_REACH) * RINGS))]
        const tall = max(LOWEST_BUILDING, height * TALLER)
        const walls = anticlockwise(corners)
        walls.forEach((corner, i) => into.wall(corner, walls[(i + 1) % walls.length], tall))
        into.flat(walls, tall)
      }
    })
  const growing = await step(() => [...rings.map((ring) => ring.mesh(white, true)), school.mesh(ink, true)])

  /* ---------- roads and water, cut off at the edge of the table ---------- */
  const roads = new Surface()
  await step(() => {
    const onTable = ({ x, y }: Vector2) => hypot(x, y) < TABLE_REACH - 4
    for (const { size, line } of town.roads) {
      const points = pointsOf(line, middle)
      points.slice(1).forEach((end, i) => {
        const start = points[i]
        const pieces = max(1, ceil(start.distanceTo(end) / 12))
        for (let piece = 0; piece < pieces; piece++) {
          const [a, b] = [start.clone().lerp(end, piece / pieces), start.clone().lerp(end, (piece + 1) / pieces)]
          // Bigger roads lie a little higher, so a crossing doesn't flicker.
          if (onTable(a) && onTable(b)) roads.strip(a, b, ROAD_WIDTHS[size] ?? 9, 0.3 + size * 0.05)
        }
      })
    }
  })
  const lakes = new Surface()
  await step(() => {
    for (const outline of town.water) {
      const shore = pointsOf(outline, middle)
      if (!shore.some(({ x, y }) => hypot(x, y) < TABLE_REACH - 20)) continue
      for (const point of shore) point.multiplyScalar(min(1, (TABLE_REACH - 5) / (point.length() || 1)))
      lakes.flat(anticlockwise(shore), 0.12)
    }
  })
  model.add(...growing, roads.mesh(asphalt, false), lakes.mesh(water, false))

  /* ---------- how far five minutes' walk is ---------- */
  const walk = new Group()
  const dash = new BoxGeometry((fiveMinutes * 2 * PI * 0.46) / DASHES, 0.6, 2.6)
  for (let i = 0; i < DASHES; i++) {
    const turn = (i / DASHES) * PI * 2
    const mesh = new Mesh(dash, dashed)
    mesh.position.set(cos(turn) * fiveMinutes, 1, sin(turn) * fiveMinutes)
    mesh.rotation.y = -turn + PI / 2
    walk.add(mesh)
  }
  walk.visible = fiveMinutes < TABLE_REACH
  model.add(walk)

  return {
    model,
    /** Raises the town as far as this, from 0 to 1. */
    rise: (share: number) => {
      growing.forEach((part, index) => {
        const risen = clamp(share * 1.9 - min(index, RINGS - 1) * 0.16)
        part.visible = risen > 0
        part.scale.y = max(0.002, easeOutBack(risen))
      })
      walk.scale.setScalar(max(0.001, easeOut(clamp(share * 1.4 - 0.4))))
    },
    dispose: () => {
      model.traverse((part) => part instanceof Mesh && (part.geometry as BufferGeometry).dispose())
      for (const material of materials) material.dispose()
    },
  }
}
export type Town = Awaited<ReturnType<typeof createTown>>

/** Around a place that is somewhere within `radius`: a soft round spot on the ground, cut off at the edge of the table. */
export function roughSpot(x: number, z: number, radius: number, material: Material) {
  const spot = new Surface()
  const edge = Array.from({ length: 64 }, (_, i) => {
    const turn = (i / 64) * PI * 2
    const point = new Vector2(x + cos(turn) * radius, z + sin(turn) * radius)
    const far = point.length()
    return far > TABLE_REACH - 5 ? point.multiplyScalar((TABLE_REACH - 5) / far) : point
  })
  spot.flat(anticlockwise(edge), 0.7)
  const mesh = spot.mesh(material, false)
  mesh.receiveShadow = false
  return mesh
}
