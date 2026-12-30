import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  type Material,
  Mesh,
  MeshStandardMaterial,
  Shape,
  TorusGeometry,
} from "three"
import type { PropertyType } from "@/types"
import { markShape } from "./keyring"
import { INK, YELLOW } from "./materials"
import { PI } from "./maths"
import type { Stage } from "./stage"

/* One small building for each kind of home, made like an architect's card model: white walls, ink roofs, one colour. */

export type Kind = PropertyType | "all"

/** Shapes every model shares. */
const createShapes = () => ({
  box: new BoxGeometry(1, 1, 1),
  ball: new IcosahedronGeometry(1, 2),
  pipe: new CylinderGeometry(1, 1, 1, 18),
  hoop: new TorusGeometry(1, 0.12, 8, 24, PI),
})

const createPaints = (stage: Stage) => ({
  white: stage.inWhiteRoom(new MeshStandardMaterial({ color: 0xfdfcf8, roughness: 0.82 }), 0.95),
  grey: stage.inWhiteRoom(new MeshStandardMaterial({ color: 0xd9dbe0, roughness: 0.8 }), 0.95),
  ink: new MeshStandardMaterial({ color: INK, roughness: 0.6 }),
  yellow: new MeshStandardMaterial({ color: YELLOW, roughness: 0.62 }),
  leaf: new MeshStandardMaterial({ color: 0x5f8f63, roughness: 0.9 }),
  water: new MeshStandardMaterial({ color: 0x7fb9cf, roughness: 0.18 }),
})
type Paint = keyof ReturnType<typeof createPaints>

export interface Kit {
  shapes: ReturnType<typeof createShapes>
  paints: ReturnType<typeof createPaints>
}
export const createKit = (stage: Stage): Kit => ({ shapes: createShapes(), paints: createPaints(stage) })

/** Puts together one building and what stands in its yard. Heights are measured from the ground. */
class Builder {
  readonly building = new Group()
  readonly yard = new Group()
  /** Goes from dark to lit. Every building has its own. */
  readonly glass = new MeshStandardMaterial({ color: 0x3a4152, roughness: 0.25, metalness: 0.1, emissive: 0xffb52e, emissiveIntensity: 0 })
  /** Lifted off a little when the kind is chosen. */
  readonly roofs: { part: Mesh; y: number }[] = []
  readonly doors: Group[] = []
  private readonly kit: Kit

  constructor(kit: Kit) {
    this.kit = kit
  }

  private put(into: Group, shape: BufferGeometry, material: Material, size: [number, number, number], at: [number, number, number]) {
    const part = new Mesh(shape, material)
    part.scale.set(...size)
    part.position.set(...at)
    part.castShadow = part.receiveShadow = true
    into.add(part)
    return part
  }
  /** Its size, its colour, and where the middle of its underside is. */
  box(width: number, height: number, depth: number, paint: Paint, x = 0, y = 0, z = 0, into = this.building) {
    return this.put(into, this.kit.shapes.box, this.kit.paints[paint], [width, height, depth], [x, y + height / 2, z])
  }
  window(width: number, height: number, x: number, y: number, z: number, onSide = false) {
    const pane = this.put(this.building, this.kit.shapes.box, this.glass, onSide ? [0.012, height, width] : [width, height, 0.012], [x, y + height / 2, z])
    pane.castShadow = false
  }
  door(width: number, height: number, x: number, y: number, z: number, paint: Paint = "yellow") {
    const hinge = new Group()
    hinge.position.set(x - width / 2, y, z)
    this.box(width, height, 0.02, paint, width / 2, 0, 0.008, hinge)
    this.building.add(hinge)
    this.window(width * 0.94, height * 0.97, x, y, z - 0.001)
    this.doors.push(hinge)
  }
  roof(part: Mesh) {
    this.roofs.push({ part, y: part.position.y })
    return part
  }
  /** A roof with two slopes, sticking out by `eaves` on every side. */
  gable(width: number, height: number, depth: number, y: number, eaves: number) {
    const shape = new Shape()
    shape.moveTo(-width / 2 - eaves, 0)
    shape.lineTo(width / 2 + eaves, 0)
    shape.lineTo(0, height)
    shape.closePath()
    const body = new ExtrudeGeometry(shape, { depth: depth + eaves * 2, bevelEnabled: false })
    body.translate(0, 0, -depth / 2 - eaves)
    return this.roof(this.put(this.building, body, this.kit.paints.ink, [1, 1, 1], [0, y, 0]))
  }

  /* ---------- the yard ---------- */

  yardBox(width: number, height: number, depth: number, paint: Paint, x: number, y: number, z: number) {
    this.box(width, height, depth, paint, x, y, z, this.yard)
  }
  tree(x: number, z: number, size: number) {
    const { shapes, paints } = this.kit
    this.put(this.yard, shapes.box, paints.ink, [0.022 * size, 0.12 * size, 0.022 * size], [x, 0.06 * size, z])
    this.put(this.yard, shapes.ball, paints.leaf, [0.1 * size, 0.115 * size, 0.1 * size], [x, 0.2 * size, z])
  }
  /** A tree that is always there. */
  gardenTree(x: number, z: number, size: number) {
    const { shapes, paints } = this.kit
    this.box(0.025 * size, 0.12 * size, 0.025 * size, "ink", x, 0, z)
    this.put(this.building, shapes.ball, paints.leaf, [0.095 * size, 0.095 * size, 0.095 * size], [x, 0.19 * size, z])
  }
  plant(x: number, z: number, size = 1) {
    const { shapes, paints } = this.kit
    this.put(this.yard, shapes.pipe, paints.ink, [0.035 * size, 0.06 * size, 0.035 * size], [x, 0.03 * size, z])
    this.put(this.yard, shapes.ball, paints.leaf, [0.055 * size, 0.065 * size, 0.055 * size], [x, 0.1 * size, z])
  }
  bicycleRack(x: number, z: number) {
    this.put(this.yard, this.kit.shapes.hoop, this.kit.paints.ink, [0.075, 0.075, 0.075], [x, 0, z]).rotation.y = PI / 2.6
  }
  car(x: number, z: number) {
    const { shapes, paints } = this.kit
    this.put(this.yard, shapes.box, paints.yellow, [0.4, 0.075, 0.17], [x, 0.075, z])
    this.put(this.yard, shapes.box, paints.ink, [0.21, 0.065, 0.15], [x - 0.02, 0.14, z])
    for (const along of [-0.12, 0.12])
      for (const across of [-0.085, 0.085]) this.put(this.yard, shapes.pipe, paints.ink, [0.04, 0.02, 0.04], [x + along, 0.04, z + across]).rotation.x = PI / 2
  }
  mark() {
    const body = new ExtrudeGeometry(markShape(0.0255), {
      depth: 0.2,
      bevelEnabled: true,
      bevelSize: 0.01,
      bevelThickness: 0.01,
      bevelSegments: 2,
      curveSegments: 28,
    })
    this.put(this.building, body, this.kit.paints.ink, [1, 1, 1], [0, 0.39, -0.1])
  }
}

/** How each one is drawn, and how much larger or smaller, so a bunk bed and a tower carry about the same weight. */
const BUILDINGS: Record<Kind, { size: number; build: (b: Builder) => void }> = {
  all: {
    size: 1,
    build: (b) => {
      b.mark()
      b.tree(-0.46, 0.3, 1)
      b.tree(0.46, 0.28, 0.8)
      b.tree(0.44, -0.3, 1.1)
    },
  },
  bedspace: {
    size: 1.16,
    build: (b) => {
      b.box(0.78, 0.03, 0.6, "grey")
      b.box(0.78, 0.5, 0.03, "white", 0, 0.03, -0.285)
      b.box(0.03, 0.5, 0.6, "white", -0.375, 0.03)
      for (const y of [0.09, 0.32]) {
        b.box(0.6, 0.03, 0.27, "ink", 0.02, y, -0.12)
        b.box(0.57, 0.045, 0.24, "white", 0.02, y + 0.03, -0.12)
        b.box(0.36, 0.055, 0.25, "yellow", 0.12, y + 0.033, -0.12)
        b.box(0.11, 0.035, 0.17, "white", -0.2, y + 0.075, -0.12)
      }
      for (const x of [-0.28, 0.32]) for (const z of [-0.245, 0.005]) b.box(0.022, 0.5, 0.022, "ink", x, 0.03, z)
      for (const y of [0.16, 0.24]) b.box(0.016, 0.014, 0.1, "ink", 0.32, y, -0.12)

      // A mat, and slippers beside it.
      b.yardBox(0.34, 0.012, 0.18, "yellow", 0.02, 0, 0.42)
      b.yardBox(0.05, 0.02, 0.1, "ink", 0.3, 0, 0.42)
      b.yardBox(0.05, 0.02, 0.1, "ink", 0.37, 0, 0.4)
      b.plant(-0.46, 0.36)
    },
  },
  "boarding-house": {
    size: 0.98,
    build: (b) => {
      b.box(0.86, 0.3, 0.42, "white")
      b.box(0.92, 0.025, 0.56, "ink", 0, 0.3, 0.05)
      b.box(0.86, 0.27, 0.42, "white", 0, 0.325)
      b.gable(0.56, 0.2, 0.86, 0.595, 0.05).rotation.y = PI / 2
      for (const x of [-0.28, 0, 0.28]) {
        b.door(0.095, 0.2, x, 0.325, 0.212)
        b.window(0.1, 0.1, x + 0.14, 0.41, 0.214)
        b.door(0.095, 0.2, x, 0, 0.212, "ink")
        b.window(0.1, 0.1, x + 0.14, 0.09, 0.214)
      }
      for (let i = 0; i < 9; i++) b.box(0.01, 0.09, 0.01, "ink", -0.44 + i * 0.11, 0.325, 0.32)
      b.box(0.9, 0.012, 0.014, "ink", 0, 0.415, 0.32)

      // Washing on a line.
      for (const x of [-0.42, 0.42]) b.yardBox(0.018, 0.27, 0.018, "ink", x, 0, 0.44)
      b.yardBox(0.84, 0.008, 0.008, "ink", 0, 0.26, 0.44)
      const washing: [Paint, number][] = [
        ["yellow", 0.12],
        ["white", 0.1],
        ["ink", 0.13],
        ["yellow", 0.1],
        ["white", 0.12],
      ]
      washing.forEach(([paint, width], i) => b.yardBox(width, 0.13 + (i % 2) * 0.04, 0.01, paint, -0.3 + i * 0.15, 0.12 - (i % 2) * 0.04, 0.44))
    },
  },
  dormitory: {
    size: 0.97,
    build: (b) => {
      b.box(0.8, 0.78, 0.44, "white")
      b.roof(b.box(0.86, 0.04, 0.5, "ink", 0, 0.78))
      for (let floor = 0; floor < 3; floor++) {
        const y = 0.07 + floor * 0.255
        for (let i = 0; i < 4; i++) if (floor || i === 0 || i === 3) b.window(0.11, 0.13, -0.285 + i * 0.19, y, 0.222)
        for (const z of [-0.1, 0.1]) b.window(0.11, 0.13, 0.402, y, z, true)
      }
      b.door(0.15, 0.18, 0, 0, 0.222)
      b.box(0.28, 0.02, 0.12, "yellow", 0, 0.195, 0.27)

      for (let i = 0; i < 4; i++) b.bicycleRack(-0.4 + i * 0.1, 0.42)
      b.yardBox(0.26, 0.018, 0.08, "yellow", 0.22, 0.06, 0.43)
      for (const x of [0.12, 0.32]) b.yardBox(0.02, 0.06, 0.07, "ink", x, 0, 0.43)
      b.tree(0.5, 0.2, 0.9)
    },
  },
  room: {
    size: 1.34,
    build: (b) => {
      b.box(0.56, 0.36, 0.46, "white")
      const roof = b.roof(b.box(0.66, 0.035, 0.6, "ink", 0, 0.385, 0.02))
      roof.rotation.x = 0.17
      b.door(0.13, 0.26, -0.12, 0, 0.232)
      b.window(0.15, 0.13, 0.12, 0.13, 0.234)
      b.window(0.16, 0.13, 0.282, 0.13, 0, true)
      b.box(0.24, 0.02, 0.12, "grey", -0.12, 0, 0.29)
      b.gardenTree(0.37, 0.2, 0.95)

      b.yardBox(0.14, 0.09, 0.13, "yellow", 0.18, 0, 0.42)
      b.yardBox(0.14, 0.12, 0.02, "yellow", 0.18, 0.09, 0.365)
      b.plant(-0.42, 0.4)
      b.plant(-0.32, 0.45, 0.8)
    },
  },
  studio: {
    size: 1.12,
    build: (b) => {
      b.box(0.54, 0.56, 0.5, "white")
      b.roof(b.box(0.6, 0.035, 0.56, "ink", 0, 0.56))
      b.window(0.3, 0.34, 0.07, 0.14, 0.252)
      b.window(0.32, 0.34, 0.272, 0.14, 0.05, true)
      for (const x of [-0.03, 0.07, 0.17]) b.box(0.01, 0.34, 0.012, "white", x, 0.14, 0.258)
      b.box(0.3, 0.01, 0.012, "white", 0.07, 0.31, 0.258)
      b.door(0.11, 0.26, -0.18, 0, 0.252)
      b.box(0.17, 0.13, 0.17, "white", -0.13, 0.595, -0.12)

      b.plant(0.12, 0.42)
      b.plant(0.24, 0.42, 0.85)
      b.plant(0.36, 0.42, 1.1)
      b.tree(-0.48, 0.12, 1)
    },
  },
  apartment: {
    size: 0.94,
    build: (b) => {
      b.box(0.7, 0.92, 0.44, "white")
      b.roof(b.box(0.75, 0.035, 0.49, "ink", 0, 0.92))
      for (let floor = 0; floor < 3; floor++) {
        const y = floor * 0.3
        for (const x of [-0.18, 0.17]) {
          if (!floor && x < 0) continue
          b.window(0.19, 0.17, x, 0.09 + y, 0.222)
          if (!floor) continue
          b.box(0.25, 0.018, 0.12, "ink", x, 0.05 + y, 0.275)
          b.box(0.25, 0.075, 0.012, (floor + (x > 0 ? 1 : 0)) % 2 ? "yellow" : "grey", x, 0.065 + y, 0.33)
        }
        b.window(0.14, 0.14, 0.352, 0.1 + y, 0, true)
      }
      b.door(0.13, 0.22, -0.18, 0, 0.222)

      b.car(0.2, 0.43)
      b.tree(-0.48, 0.3, 1)
    },
  },
  condominium: {
    size: 0.84,
    build: (b) => {
      b.box(0.62, 0.16, 0.5, "grey")
      b.box(0.44, 0.94, 0.36, "white", 0, 0.16)
      b.roof(b.box(0.48, 0.03, 0.4, "ink", 0, 1.1))
      b.roof(b.box(0.16, 0.06, 0.14, "ink", -0.06, 1.13))
      for (let floor = 0; floor < 7; floor++) {
        const y = 0.2 + floor * 0.129
        b.window(0.36, 0.066, 0, y, 0.182)
        b.window(0.28, 0.066, 0.222, y, 0, true)
      }
      for (const x of [-0.06, 0.06]) b.box(0.012, 0.94, 0.012, "white", x, 0.16, 0.186)
      b.door(0.14, 0.13, 0, 0, 0.252)

      // A pool.
      b.yardBox(0.46, 0.008, 0.22, "white", 0.12, 0, 0.42)
      b.yardBox(0.4, 0.012, 0.16, "water", 0.12, 0, 0.42)
      b.tree(-0.46, 0.34, 1.1)
      b.tree(0.5, 0.05, 1)
    },
  },
  house: {
    size: 1.1,
    build: (b) => {
      b.box(0.56, 0.34, 0.44, "white")
      b.gable(0.56, 0.27, 0.44, 0.34, 0.055)
      for (const x of [0.15, -0.17]) b.window(0.13, 0.13, x, 0.13, 0.222)
      b.door(0.12, 0.23, -0.01, 0, 0.222)
      b.window(0.15, 0.13, 0.282, 0.13, 0, true)
      b.box(0.2, 0.02, 0.12, "grey", -0.01, 0, 0.28)
      b.gardenTree(-0.4, 0.12, 1.15)
      b.gardenTree(0.4, -0.12, 0.85)

      // A fence with a gap for the path.
      for (let i = 0; i < 11; i++) if (i !== 4 && i !== 5) b.yardBox(0.022, 0.1, 0.022, "ink", -0.52 + i * 0.104, 0, 0.47)
      b.yardBox(0.33, 0.014, 0.014, "ink", -0.36, 0.07, 0.47)
      b.yardBox(0.45, 0.014, 0.014, "ink", 0.3, 0.07, 0.47)
      b.yardBox(0.14, 0.008, 0.2, "yellow", -0.05, 0, 0.36)
    },
  },
}

export const KINDS = Object.keys(BUILDINGS) as Kind[]

export function createBuilding(kit: Kit, kind: Kind) {
  const { size, build } = BUILDINGS[kind]
  const builder = new Builder(kit)
  build(builder)
  const { building, yard, glass, roofs, doors } = builder
  return { building, yard, glass, roofs, doors, size }
}
export type SmallBuilding = ReturnType<typeof createBuilding>
