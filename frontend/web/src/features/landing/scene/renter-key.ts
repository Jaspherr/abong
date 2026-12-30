import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Group, Mesh, Path, Shape, Sphere, Vector3 } from "three"
import type { KeyCuts } from "@/lib/key-cuts"
import { drawnTexture, type Materials, pillow, solid } from "./materials"
import { abs, clamp, max, min, PI } from "./maths"

/* The blade, in key units: the whole key is about 2.7 long. */
const LENGTH = 1.72
const WIDTH = 0.4
const THICKNESS = 0.092
/** How far every edge is worn off. */
const WORN = 0.011
/** Where each answer cuts, measured from the bow: rent, cash, people, school, kind. */
const CUTS_AT = [0.3, 0.56, 0.82, 1.08, 1.34]
const TIP = 0.19
const STEPS = 260

/** How deep the grooves along the front are, at `across` from the middle. */
function frontGroove(across: number) {
  const wide =
    across < -0.122
      ? 0
      : across < -0.1
        ? ((across + 0.122) / 0.022) * 0.03
        : across < -0.052
          ? 0.03
          : across < -0.03
            ? (1 - (across + 0.052) / 0.022) * 0.03
            : 0
  const step = across > 0.006 && across < 0.03 ? ((across - 0.006) / 0.024) * 0.018 : across >= 0.03 ? 0.018 : 0
  return wide + step
}
const backGroove = (across: number) => (across > -0.075 && across < 0.01 ? min(1, (across + 0.075) / 0.02, (0.01 - across) / 0.02) * 0.03 : 0)

/** Points across the blade: close together at the edges of a groove, evenly spread between them. */
const ACROSS = [
  ...[-0.2, -0.122, -0.1, -0.075, -0.055, -0.052, -0.03, -0.01, 0.006, 0.01, 0.03, 0.2].flatMap((edge) => [edge - 0.0012, edge + 0.0012]),
  ...Array.from({ length: 23 }, (_, i) => -0.2 + i * 0.0182),
]
  .filter((across) => across >= -0.2 && across <= 0.2)
  .toSorted((a, b) => a - b)

/** The blade of the renter's key. Its shape is worked out again each time a cut changes depth. */
class Blade extends BufferGeometry {
  constructor() {
    super()
    const rows = STEPS + 1
    // Front, worn edge, side, worn edge, and the same again on the other side, then the back.
    const strips = [ACROSS.length, 2, 2, 2, 2, 2, 2, ACROSS.length]
    const count = strips.reduce((sum, width) => sum + width, 0) * rows
    const index: number[] = []
    let start = 0
    for (const width of strips) {
      for (let row = 0; row < STEPS; row++) {
        for (let i = 0; i < width - 1; i++) {
          const a = start + row * width + i
          index.push(a, a + width, a + 1, a + 1, a + width, a + width + 1)
        }
      }
      start += width * rows
    }
    this.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3))
    this.setAttribute("uv", new BufferAttribute(new Float32Array(count * 2), 2))
    this.setIndex(index)
    this.boundingSphere = new Sphere(new Vector3(0, -LENGTH / 2, 0), LENGTH * 0.62)
  }

  cut(depths: readonly number[]) {
    const position = this.attributes.position.array
    const uv = this.attributes.uv.array
    let at = 0
    const put = (across: number, along: number, z: number) => {
      position[at * 3] = across
      position[at * 3 + 1] = -along
      position[at * 3 + 2] = z
      uv[at * 2] = across * 1.1 + 0.5
      uv[at * 2 + 1] = along * 0.55
      at++
    }

    const edges = Array.from({ length: STEPS + 1 }, (_, row) => {
      const along = (LENGTH * row) / STEPS
      let high = WIDTH / 2
      let low = -WIDTH / 2
      CUTS_AT.forEach((middle, i) => {
        high = min(high, WIDTH / 2 - max(0, depths[i] - max(0, abs(along - middle) - 0.032) * 1.12))
      })
      const tip = along - (LENGTH - TIP)
      if (tip > 0) {
        high = min(high, WIDTH / 2 - 0.02 - tip * 0.98)
        low = max(low, -WIDTH / 2 + max(0, tip - 0.06) * 1.05)
      }
      if (high < low + 0.03) {
        const middle = (high + low) / 2
        high = middle + 0.015
        low = middle - 0.015
      }
      return { along, high, low }
    })
    const each = (draw: (along: number, high: number, low: number) => void) => edges.forEach(({ along, high, low }) => draw(along, high, low))
    const front = (across: number) => THICKNESS / 2 - frontGroove(across)
    const back = (across: number) => -THICKNESS / 2 + backGroove(across)

    each((along, high, low) => {
      for (const point of ACROSS) {
        const across = clamp(point, low + WORN, high - WORN)
        put(across, along, front(across))
      }
    })
    each((along, high) => {
      const z = front(high - WORN)
      put(high - WORN, along, z)
      put(high, along, z - WORN)
    })
    each((along, high) => {
      put(high, along, front(high - WORN) - WORN)
      put(high, along, back(high - WORN) + WORN)
    })
    each((along, high) => {
      const z = back(high - WORN)
      put(high, along, z + WORN)
      put(high - WORN, along, z)
    })
    each((along, _high, low) => {
      const z = back(low + WORN)
      put(low + WORN, along, z)
      put(low, along, z + WORN)
    })
    each((along, _high, low) => {
      put(low, along, back(low + WORN) + WORN)
      put(low, along, front(low + WORN) - WORN)
    })
    each((along, _high, low) => {
      const z = front(low + WORN)
      put(low, along, z - WORN)
      put(low + WORN, along, z)
    })
    each((along, high, low) => {
      for (const point of ACROSS.toReversed()) {
        const across = clamp(point, low + WORN, high - WORN)
        put(across, along, back(across))
      }
    })
    this.attributes.position.needsUpdate = this.attributes.uv.needsUpdate = true
    this.computeVertexNormals()
    pillow(this, 0.55, 0, -LENGTH * 0.45, 0.2)
  }
}

/** An arch: the shape in the Kasya mark, and the shape of a doorway. */
export function arch<T extends Path>(path: T, width: number, top: number, bottom: number, corner = 0) {
  const half = width / 2
  if (corner) {
    path.moveTo(-half + corner, bottom)
    path.lineTo(half - corner, bottom)
    path.quadraticCurveTo(half, bottom, half, bottom + corner)
  } else {
    path.moveTo(-half, bottom)
    path.lineTo(half, bottom)
  }
  path.lineTo(half, top - half)
  path.absarc(0, top - half, half, 0, PI, false)
  if (corner) {
    path.lineTo(-half, bottom + corner)
    path.quadraticCurveTo(-half, bottom, -half + corner, bottom)
  }
  path.closePath()
  return path
}

const BOW = { half: 0.53, top: 0.98, neck: 0.205 }

function bowShape() {
  const { half, top, neck } = BOW
  const shape = new Shape()
  shape.moveTo(-neck, -0.16)
  shape.lineTo(neck, -0.16)
  shape.lineTo(neck, -0.02)
  shape.quadraticCurveTo(neck, 0.05, neck + 0.08, 0.075)
  shape.lineTo(half - 0.06, 0.115)
  shape.quadraticCurveTo(half, 0.135, half, 0.21)
  shape.lineTo(half, top - half)
  shape.absarc(0, top - half, half, 0, PI, false)
  shape.lineTo(-half, 0.21)
  shape.quadraticCurveTo(-half, 0.135, -half + 0.06, 0.115)
  shape.lineTo(-neck - 0.08, 0.075)
  shape.quadraticCurveTo(-neck, 0.05, -neck, -0.02)
  shape.closePath()
  shape.holes.push(arch(new Path(), 0.36, 0.84, 0.5))
  return shape
}

/** The stamped name and the coined edge, as on a real key blank. */
function bowStamp() {
  const size = 1024
  const texture = drawnTexture(size, size, (context) => {
    const { half, top } = BOW
    context.fillStyle = "#fff"
    context.fillRect(0, 0, size, size)
    context.translate(size * 0.5, size * (1 - 0.2 / 1.2))
    context.scale(size / 1.2, -size / 1.2)
    context.lineJoin = "round"
    context.strokeStyle = "#5a5a5a"
    context.lineWidth = 0.02
    const edge = 0.445
    context.beginPath()
    context.moveTo(-edge, 0.24)
    context.lineTo(-edge, top - half)
    context.arc(0, top - half, edge, PI, 0, true)
    context.lineTo(edge, 0.24)
    context.quadraticCurveTo(edge, 0.195, edge - 0.05, 0.188)
    context.lineTo(-edge + 0.05, 0.188)
    context.quadraticCurveTo(-edge, 0.195, -edge, 0.24)
    context.stroke()
    context.scale(1, -1)
    context.fillStyle = "#4a4a4a"
    context.textAlign = "center"
    context.font = '700 0.215px "Funnel Display Variable", sans-serif'
    context.letterSpacing = "-0.006px"
    context.fillText("kasya", 0, -0.27)
  })
  texture.repeat.set(1 / 1.2, 1 / 1.2)
  texture.offset.set(0.5, 0.2 / 1.2)
  return texture
}

export interface RenterKey {
  /** Hangs from its own origin, which sits in the arched hole. */
  object: Group
  /** Cuts this key and every copy of it. */
  cut: (depths: readonly number[]) => void
  /** The same key somewhere else on the page. */
  copy: () => Group
}

/** The key a renter's answers cut. Five answers, five cuts. */
export function createRenterKey({ steel }: Materials, cuts: KeyCuts): RenterKey {
  const bow = new ExtrudeGeometry(bowShape(), {
    depth: 0.074,
    bevelEnabled: true,
    bevelSize: 0.016,
    bevelThickness: 0.016,
    bevelSegments: 4,
    curveSegments: 40,
  })
  bow.translate(0, 0, -0.037)
  pillow(bow, 0.42, 0, 0.5)
  const face = steel.clone()
  face.bumpMap = bowStamp()
  face.bumpScale = 2.4
  face.roughnessMap = null
  face.roughness = 0.3

  const blade = new Blade()
  blade.cut(cuts)
  const bladeMesh = new Mesh(blade, steel)
  bladeMesh.position.y = -0.14
  const key = new Group()
  key.add(new Mesh(bow, [face, steel]), bladeMesh)
  key.position.y = -0.8
  const object = new Group()
  object.add(key)
  solid(object)
  return { object, cut: (depths) => blade.cut(depths), copy: () => object.clone() }
}
