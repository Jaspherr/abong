import { BoxGeometry, Group, type Material, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, ShadowMaterial } from "three"
import type { HouseRoom } from "../scene-board"
import { INK, YELLOW } from "./materials"
import { abs, ceil, clamp, floor, inSteps, max, PI } from "./maths"
import type { Stage } from "./stage"

/* A place cut open, built only from what its listing says: its rooms, its beds, and which of them are free. */

const DEPTH = 1.75
const HEIGHT = 1.2
const FLOOR = 0.07
const BASE = 0.12
const BED = { width: 0.46, length: 0.98 }

const easeOut = (share: number) => 1 - (1 - share) ** 4

interface Room {
  group: Group
  out: number
  speed: number
}

/** Something that is put up between two points of the building work, both from 0 to 1. */
interface Part {
  from: number
  lasts: number
  show: (share: number) => void
}

/** How far the roof comes down, and from where on it's inside the picture. On narrow screens it has less room above it, and floats higher. */
const DROPS = { from: 1.8, seen: 0.7 }
const LIFT = 0.62

export function createHouse(stage: Stage, rooms: HouseRoom[], narrow: boolean) {
  const lift = narrow ? LIFT : 0
  const drops = narrow ? DROPS.seen : DROPS.from
  const house = new Group()
  house.name = "house"
  const cube = new BoxGeometry(1, 1, 1)
  const paint = (color: number | string, roughness: number, metalness = 0) => stage.inWhiteRoom(new MeshStandardMaterial({ color, roughness, metalness }), 0.62)
  const white = paint(0xfcfbf8, 0.86)
  const pale = paint(0xe6e7ea, 0.85)
  const ink = paint(INK, 0.55)
  const free = paint(YELLOW, 0.7)
  const taken = paint(0xb9bfcc, 0.85)
  const glass = paint(0xbcd6e6, 0.2, 0.1)
  const ground = new ShadowMaterial({ transparent: true, opacity: 0.2, color: 0x1b2030 })
  const materials = [white, pale, ink, free, taken, glass, ground]

  const columns = rooms.length > 1 ? 2 : 1
  const floors = ceil(rooms.length / columns)
  /** Beds stand side by side, two high when there are more than two. */
  const standing = ({ perBed, beds }: HouseRoom) => (!perBed ? 0 : beds.length <= 2 ? beds.length : ceil(beds.length / 2))
  const usual = columns > 1 ? 2.15 : rooms[0].perBed && rooms[0].beds.length >= 6 ? 3.1 : 2.7
  // A room with many beds makes every room wider, so no two beds share a place.
  const width = rooms.reduce((widest, room) => max(widest, standing(room) * (BED.width + 0.01) + 0.3), usual)
  const left = (-columns * width) / 2

  const parts: Part[] = []
  /** Its size, and where the middle of its underside is. */
  const box = (into: Object3D, material: Material, size: [number, number, number], [x, y, z]: [number, number, number]) => {
    const mesh = new Mesh(cube, material)
    mesh.scale.set(...size)
    mesh.position.set(x, y + size[1] / 2, z)
    mesh.castShadow = mesh.receiveShadow = true
    into.add(mesh)
    return mesh
  }
  const put = (object: Object3D, from: number, lasts: number, move: (share: number) => void) =>
    parts.push({
      from,
      lasts,
      show: (share) => {
        object.visible = share > 0
        if (share) move(easeOut(share))
      },
    })
  /** Walls grow out of the ground. */
  const rise = (wall: Mesh, from: number) => {
    const [y, height] = [wall.position.y, wall.scale.y]
    put(wall, from, 0.16, (share) => {
      wall.scale.y = max(0.001, height * share)
      wall.position.y = y - (height * (1 - share)) / 2
    })
  }
  /** Furniture is set down from above. */
  const drop = (thing: Object3D, from: number) => {
    const y = thing.position.y
    put(thing, from, 0.16, (share) => {
      thing.position.y = y + (1 - share) * 1.5
      thing.scale.setScalar(0.4 + 0.6 * share)
    })
  }
  const appear = (thing: Object3D, from: number) => parts.push({ from, lasts: 0.16, show: (share) => (thing.visible = share > 0.4) })

  /* ---------- the plan, drawn on the ground first ---------- */
  const plan = new Group()
  house.add(plan)
  const line = (x: number, z: number, across: boolean, order: number) => {
    const length = across ? columns * width : DEPTH
    const mesh = box(plan, ink, across ? [length, 0.012, 0.022] : [0.022, 0.012, length], [x, 0.002, z])
    return (share: number) => (mesh.scale[across ? "x" : "z"] = max(0.001, length * easeOut(clamp(share * 1.6 - order * 0.12))))
  }
  const lines = [line(0, -DEPTH / 2, true, 0), line(0, DEPTH / 2, true, 1)]
  for (let i = 0; i <= columns; i++) lines.push(line(left + i * width, 0, false, 2 + i))
  const base = { width: columns * width + 0.16, depth: DEPTH + 0.16 }
  rise(box(house, pale, [base.width, BASE, base.depth], [0, 0, 0]), 0.12)

  /* ---------- the rooms ---------- */
  /** Where a key can stand: on every free bed. */
  const beds: { stand: Object3D; from: number; height: number }[] = []
  const built: Room[] = rooms.map((room, index) => {
    const [storey, column] = [floor(index / columns), index % columns]
    const from = 0.18 + storey * 0.17 + column * 0.05
    const group = new Group()
    group.name = "room"
    group.position.set(left + column * width + width / 2, BASE + storey * (HEIGHT + FLOOR), 0)
    house.add(group)

    if (storey) {
      const slab = box(group, white, [width + 0.04, FLOOR, DEPTH + 0.04], [0, -FLOOR, 0])
      put(slab, from - 0.03, 0.16, (share) => (slab.position.z = (1 - share) * -2.2))
    }
    rise(box(group, white, [width, HEIGHT, 0.05], [0, 0, -DEPTH / 2]), from)
    if (!column) rise(box(group, white, [0.05, HEIGHT, DEPTH], [-width / 2, 0, 0]), from + 0.03)
    if (columns > 1 && !column) rise(box(group, white, [0.04, HEIGHT, DEPTH * 0.62], [width / 2, 0, -DEPTH * 0.19]), from + 0.05)
    const windowAt = columns > 1 ? 0.35 : width * 0.24
    const pane = box(group, glass, [0.5, 0.42, 0.02], [windowAt, 0.52, -DEPTH / 2 + 0.03])
    pane.castShadow = false
    appear(pane, from + 0.1)
    appear(box(group, ink, [0.54, 0.025, 0.05], [windowAt, 0.49, -DEPTH / 2 + 0.04]), from + 0.1)

    const bed = (x: number, y: number, z: number, isFree: boolean, at: number, wide: number, long: number, key: [number, number, number]) => {
      const whole = new Group()
      box(whole, ink, [wide, 0.05, long], [0, 0.1, 0])
      box(whole, white, [wide - 0.03, 0.075, long - 0.04], [0, 0.15, 0])
      box(whole, white, [wide - 0.12, 0.05, 0.17], [0, 0.225, -long / 2 + 0.14])
      box(whole, isFree ? free : taken, [wide, 0.05, long * 0.6], [0, 0.19, long * 0.17])
      whole.position.set(x, y, z)
      group.add(whole)
      drop(whole, at)
      if (!isFree) return
      const stand = new Object3D()
      stand.position.set(...key)
      group.add(stand)
      beds.push({ stand, from: at, height: group.position.y + key[1] })
    }

    if (room.perBed) {
      const stacked = room.beds.length > 2
      const places = max(1, standing(room))
      const gap = (width - 0.3) / places
      room.beds.forEach((state, order) => {
        const upper = stacked && order % 2 === 1
        const x = -width / 2 + 0.16 + gap * ((stacked ? floor(order / 2) : order) + 0.5)
        const [y, z] = [upper ? 0.44 : 0, -DEPTH / 2 + 0.56]
        // Under a bunk or another floor there's no room above the bed, so the key stands in front of it.
        const key: [number, number, number] = stacked && (!upper || storey < floors - 1) ? [x + 0.02, upper ? 0.86 : 0.5, z + 0.66] : [x, y + 0.64, z + 0.05]
        bed(x, y, z, state === "open", from + 0.12 + order * 0.012, BED.width, BED.length, key)
        if (!upper) return
        const frame = new Group()
        for (const a of [-0.215, 0.215]) for (const b of [-0.47, 0.47]) box(frame, ink, [0.028, 0.78, 0.028], [a, 0, b])
        for (const step of [0.22, 0.36]) box(frame, ink, [0.2, 0.018, 0.02], [-0.115, step, 0.48])
        frame.position.set(x, 0, z)
        group.add(frame)
        drop(frame, from + 0.1)
      })
    } else {
      const [x, z] = [-width / 2 + 0.5, -DEPTH / 2 + 0.62]
      bed(x, 0, z, room.beds[0] === "open", from + 0.12, room.sleeps > 1 ? 0.74 : 0.5, 1.02, [x, 0.64, z + 0.05])
      const kitchen = new Group()
      box(kitchen, white, [0.62, 0.42, 0.28], [0, 0, 0])
      box(kitchen, ink, [0.64, 0.025, 0.3], [0, 0.42, 0])
      kitchen.position.set(width / 2 - 0.4, 0, -DEPTH / 2 + 0.22)
      const sofa = new Group()
      box(sofa, pale, [0.66, 0.16, 0.3], [0, 0.05, 0])
      box(sofa, pale, [0.66, 0.24, 0.07], [0, 0.12, -0.14])
      sofa.position.set(width / 2 - 0.5, 0, 0.42)
      group.add(kitchen, sofa)
      drop(kitchen, from + 0.15)
      drop(sofa, from + 0.18)
      if (room.sleeps >= 4) {
        const table = new Group()
        box(table, ink, [0.5, 0.03, 0.34], [0, 0.3, 0])
        box(table, ink, [0.04, 0.3, 0.04], [0, 0, 0])
        table.position.set(-0.02, 0, 0.3)
        group.add(table)
        drop(table, from + 0.2)
      }
    }
    return { group, out: 0, speed: 0 }
  })

  /* ---------- the roof, lifted off so you can look in ---------- */
  const top = BASE + floors * (HEIGHT + FLOOR) - 0.05
  const roof = new Group()
  roof.name = "roof"
  if (rooms.length % columns === 0) box(roof, ink, [columns * width + 0.24, 0.07, DEPTH + 0.24], [0, 0, 0])
  else {
    box(roof, ink, [width + 0.18, 0.07, DEPTH + 0.24], [left + width / 2, 0, 0])
    box(roof, ink, [width + 0.1, 0.06, DEPTH + 0.2], [left + width * 1.5 + 0.05, -(HEIGHT + FLOOR), 0])
  }
  for (const part of roof.children) part.castShadow = part.receiveShadow = false
  roof.position.z = -0.1
  house.add(roof)

  const shade = new Mesh(new PlaneGeometry(30, 30), ground)
  shade.rotation.x = -PI / 2
  shade.receiveShadow = true
  house.add(shade)

  return {
    house,
    beds: beds.toSorted((a, b) => b.height - a.height),
    size: { width: columns * width, height: top + 0.62 + lift, depth: DEPTH },
    base,
    /** The roof sticks out, and is widest to the eye while it's still up in the air. */
    roof: { width: columns * width + 0.24, highest: top + 0.5 + lift + DROPS.seen },
    /** Builds it as far as this, from 0 to 1. */
    build: (share: number) => {
      const drawn = clamp(share / 0.13)
      for (const draw of lines) draw(drawn)
      for (const { from, lasts, show } of parts) show(clamp((share - from) / lasts))
      const roofed = clamp((share - 0.8) / 0.2)
      roof.visible = roofed > 0
      roof.position.y = top + 0.5 + lift + (1 - easeOut(roofed)) * drops
    },
    /** Slides one room out towards you. True while a room is moving. */
    pullOut: (chosen: number | null, seconds: number, still: boolean) => {
      let movement = 0
      built.forEach((room, index) => {
        const to = index === chosen ? 1 : 0
        if (still) room.out = to
        else
          inSteps(seconds, (each) => {
            room.speed += ((to - room.out) * 130 - room.speed * 17) * each
            room.out += room.speed * each
          })
        room.group.position.z = room.out * 0.85
        movement += abs(room.speed) + abs(to - room.out)
      })
      return movement > 0.004
    },
    dispose: () => {
      for (const material of materials) material.dispose()
      cube.dispose()
      shade.geometry.dispose()
    },
  }
}
export type House = ReturnType<typeof createHouse>
