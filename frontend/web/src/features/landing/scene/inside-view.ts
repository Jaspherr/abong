import { Group, Object3D, Vector3 } from "three"
import type { SceneBoard } from "../scene-board"
import { createHouse, type House } from "./house-model"
import { clamp, lerp, max, min, round, sin, smooth, between } from "./maths"
import { centred, inWindow, pictureOf, type Place } from "./picture"
import type { Light, Stage } from "./stage"
import { type Pose, poseOf } from "./travelling-key"

/* The best fit, cut open. It's put up as you scroll through its section, and there is a key on every free bed. */

const LIGHT: Light = { sun: { x: -0.75, y: 0.95, z: 0.75 }, power: 2.1, sky: 0.7, ground: "#dfe3ec", colour: "#ffffff" }
const PITCH = 0.36
/** It turns from the first of these to the second while it's put up. */
const TURNS = { from: -0.92, to: -0.5 }
const KEY = { renter: 0.22, plain: 0.24 }
/** How far the hole of a key is above the middle of its group. */
const HOLE = 0.95
/** Seconds a new house takes, when the best fit changes. */
const REBUILD = 1.3

interface Keys {
  renter: () => Object3D
  plain: () => Object3D
}

export function createInsideView(stage: Stage, board: SceneBoard, keys: Keys) {
  const root = new Group()
  root.name = "inside"
  stage.add(root)
  let model: House | null = null
  let held: { group: Group; key: Object3D; from: number; order: number }[] = []
  let shown: unknown = null
  let listing: string | null = null
  /** How far a house that has just replaced another has been put up. */
  let rebuilt = 1
  let stale = true
  let fitted = { for: "", unit: 1, x: 0, y: 0 }

  const spot = () => board.get("house")
  const wide = () => window.innerWidth > 860

  const build = () => {
    const now = spot()
    if (!now || now.rooms === shown) return
    if (model) {
      root.remove(model.house)
      model.dispose()
    }
    model = createHouse(stage, now.rooms, !wide())
    root.add(model.house)
    held = model.beds.map(({ stand, from }, order) => {
      const group = new Group()
      const key = order ? keys.plain() : keys.renter()
      group.name = order ? "key on a bed" : "renter's key on its bed"
      key.position.y = HOLE
      group.add(key)
      stand.add(group)
      return { group, key, from, order }
    })
    if (listing !== null && listing !== now.listing && !stage.still) rebuilt = 0
    listing = now.listing
    shown = now.rooms
    fitted.for = ""
    stale = true
  }

  /** The size and place that make the finished house fill its canvas, whatever its rooms are. Worked out for where the canvas stands still. */
  const fit = (box: Place, stands: number) => {
    const [width, height] = [box.right - box.left, box.bottom - box.top]
    const key = [round(width), round(height), listing, window.innerWidth, window.innerHeight, stands].join()
    if (fitted.for === key || !model) return fitted
    const room = wide() ? { left: 0.03, right: 0.05, top: 0.07, bottom: 0.1 } : { left: 0.04, right: 0.07, top: 0.06, bottom: 0.04 }
    const [roomWide, roomHigh] = [width * (1 - room.left - room.right), height * (1 - room.top - room.bottom)]
    const middle = { x: box.left + width * room.left + roomWide / 2, y: stands + height * room.top + roomHigh / 2 }
    const { width: w, height: h, depth: d } = model.size
    const corners = [-1, 1].flatMap((x) => [0, h].flatMap((y) => [-1, 1].map((z) => new Vector3((x * w) / 2, y, (z * d) / 2))))
    // On wide windows it comes down through the whole window, so only its sides have to stay in the picture.
    const { roof, base } = model
    const eaves = [-1, 1].flatMap((x) => [-1, 1].map((z) => new Vector3((x * roof.width) / 2, roof.highest, (z * d) / 2)))
    // The floor is there from the start, when its nearest corner points further down.
    const floor = [-1, 1].flatMap((x) => [-1, 1].map((z) => new Vector3((x * base.width) / 2, 0, (z * base.depth) / 2)))
    const trial = new Object3D()
    let unit = 100
    let { x, y } = middle
    for (let i = 0; i < 7; i++) {
      trial.position.copy(stage.at(x, y))
      trial.scale.setScalar(unit)
      const from = (turn: number, points: Vector3[]) => {
        trial.rotation.set(PITCH, turn, 0)
        trial.updateMatrixWorld(true)
        return points.map((corner) => stage.onScreen(trial.localToWorld(corner.clone())))
      }
      const house = [...from(TURNS.from, floor), ...from(TURNS.to, [...corners, ...floor])]
      const across = [...house, ...from(TURNS.to, eaves)]
      const seen = wide() ? house : across
      const [left, right] = [min(...across.map((at) => at.x)), max(...across.map((at) => at.x))]
      const [top, bottom] = [min(...seen.map((at) => at.y)), max(...seen.map((at) => at.y))]
      unit *= min(roomWide / (right - left), roomHigh / (bottom - top))
      x += middle.x - (left + right) / 2
      y += middle.y - (top + bottom) / 2
    }
    fitted = { for: key, unit, x: x - box.left, y: y - stands }
    return fitted
  }

  const place = (canvas: HTMLCanvasElement) => {
    const { box, paint } = pictureOf(canvas)
    return { box: stage.still ? centred(box) : box, onPage: box, paint }
  }
  /** Moves the house to where its canvas is now. */
  const follow = (canvas: HTMLCanvasElement, box: Place) => {
    const { unit, x, y } = fit(box, stage.still ? box.top : canvas.offsetTop)
    root.position.copy(stage.at(box.left + x, box.top + y))
    root.scale.setScalar(unit)
  }

  /** The room under the pointer, or the one the keyboard is at. */
  let pointedAt: number | null = null
  let listening: HTMLElement | null = null
  const listen = (list: HTMLElement) => {
    if (listening === list) return
    listening = list
    const { signal } = stage
    const look = (target: EventTarget | null) => {
      const item = (target as Element | null)?.closest?.("li")
      const index = item ? [...list.children].indexOf(item) : -1
      pointedAt = index < 0 ? null : index
      stale = true
      stage.kick()
    }
    list.addEventListener("pointerover", (event) => event.pointerType === "mouse" && look(event.target), { signal })
    list.addEventListener("pointerleave", () => look(null), { signal })
    list.addEventListener("focusin", (event) => look(event.target), { signal })
    list.addEventListener("focusout", () => look(null), { signal })
  }

  return {
    redraw: () => {
      fitted.for = ""
      stale = true
    },
    update: build,
    near: (room: number) => {
      const now = spot()
      return Boolean(now && inWindow(now.canvas.getBoundingClientRect(), room))
    },
    /** There is a bed here for the renter's key. */
    hasBed: () => held.length > 0 && spot() !== null,
    /** Where the renter's key stands on its bed. */
    bed: (): Pose => {
      const { canvas } = spot()!
      follow(canvas, place(canvas).box)
      const { group, key } = held[0]
      const { x } = group.scale
      group.scale.setScalar(KEY.renter)
      const pose = poseOf(key, stage)
      group.scale.setScalar(x)
      return { ...pose, shade: 0, wall: -60 }
    },
    /** One frame. `arrived`: the renter's key has reached its bed. `look`: how far the pointer is to one side. */
    step: (seconds: number, time: number, arrived: boolean, look: number, changed: boolean) => {
      const now = spot()
      if (!now || !model) return false
      listen(now.list)
      const { box, onPage, paint } = place(now.canvas)
      if (!inWindow(onPage, 30)) return false
      const section = now.section.getBoundingClientRect()
      const screen = window.innerHeight
      const scrolled = stage.still ? 1 : between(-section.top, -screen * 0.5, (section.height - screen) * 0.78)
      if (rebuilt < 1) rebuilt = min(1, rebuilt + seconds / REBUILD)
      const share = min(scrolled, rebuilt)

      follow(now.canvas, box)
      model.build(share)
      root.rotation.set(PITCH, lerp(TURNS.from, TURNS.to, smooth(share)) + look * 0.14, 0)
      const moving = model.pullOut(pointedAt, seconds, stage.still)
      for (const { group, from, order } of held) {
        const stood = clamp((share - from - 0.16) / 0.12)
        group.visible = stood > 0 && (order > 0 || arrived)
        group.scale.setScalar(max(0.001, (order ? KEY.plain : KEY.renter) * stood * (2 - stood)))
        group.rotation.y = 0.5 + (stage.still ? 0 : sin(time * 0.8 + order) * 0.35)
        group.position.y = stage.still ? 0 : sin(time * 1.1 + order * 1.3) * 0.02
      }
      // Without motion it only changes when what it shows does.
      if (stage.still && !stale && !changed) return false
      const [width, height] = [box.right - box.left, box.bottom - box.top]
      const centre = stage.at(box.left + width / 2, box.top + height * 0.52)
      if (stage.draw({ box, groups: [root], centre, reach: min(width, height) * 0.66, light: LIGHT, softness: 6, paint })) stale = false
      return moving || rebuilt < 1 || !(stage.still || stage.asleep())
    },
  }
}
