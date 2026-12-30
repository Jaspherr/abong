import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Vector3 } from "three"
import type { SceneBoard, Spots, StreetPlace } from "../scene-board"
import { INK, YELLOW } from "./materials"
import { between, clamp, cos, lerp, max, min, PI, round, sin, smooth } from "./maths"
import { centred, inWindow, pictureOf, type Place } from "./picture"
import type { Light, Stage } from "./stage"
import { createTown, roughSpot, TABLE_REACH, type Town } from "./town-model"
import { type Pose, poseOf } from "./travelling-key"

/* The streets around a school. They rise as you reach them, and the renter's key stands where they fit best. */

const LIGHT: Light = { sun: { x: -1.15, y: 0.8, z: 0.8 }, power: 2.35, sky: 0.55, ground: "#dfe3ec", colour: "#ffffff" }
/** How far behind the page the table stands. */
const BEHIND = -40
/** Seconds the streets of another school take to rise. */
const RISES = 1.5
/** The tip of the key is this far below its hole, so that's how high the hole is held. */
const KEY_HEIGHT = 2.66

/** Heights of the poles the flags stand on, in metres. Each next one is tried when a flag would cover something. */
const POLES = { school: 74, place: 46, step: 14, tries: 42 }
/** How far the key reaches to either side of where it stands, and above it, in key units. */
const KEY_HALF = 0.45
const KEY_REACH = 2.9
/** Between two flags, in pixels. */
const SPACE = 5
/** Between the table and the ends of its canvas. */
const EDGE = 10

type Spot = Spots["streets"]
interface Label {
  width: number
  height: number
}
/** Something standing on the model, and the words that belong to it. */
interface Standing {
  root: Group
  pole: Mesh
  element: HTMLElement
  best: boolean
  /** The lowest its pole can be, how high it is, and how far its words are moved along it, in pixels. */
  lowest: number
  height: number
  aside: number
}
interface Box {
  x: number
  y: number
  width: number
  height: number
}
const overlap = (a: Box, b: Box) => a.x < b.x + b.width + SPACE && b.x < a.x + a.width + SPACE && a.y < b.y + b.height + SPACE && b.y < a.y + a.height + SPACE

export function createStreetsView(stage: Stage, board: SceneBoard, renterKey: () => Object3D, step: <T>(build: () => T) => Promise<T>) {
  const root = new Group()
  root.name = "campus"
  stage.add(root)
  const poleShape = new CylinderGeometry(1.3, 1.3, 1, 8)
  const dotShape = new CylinderGeometry(7, 7, 1.6, 24)
  const ink = new MeshStandardMaterial({ color: INK, roughness: 0.5 })
  const yellow = new MeshStandardMaterial({ color: YELLOW, roughness: 0.5 })
  const soft = new MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.05, depthWrite: false })

  const holder = new Group()
  holder.name = "renter's key on the streets"
  const key = renterKey()
  key.position.y = KEY_HEIGHT
  holder.add(key)
  holder.visible = false
  root.add(holder)

  let town: { built: Town; from: Spot["town"]; middle: Spot["middle"] } | null = null
  let building: Spot | null = null
  let risen = 1
  let standing: Standing[] = []
  const flags = new Group()
  root.add(flags)
  let arranged = ""
  let fitted = { for: "", scale: 1, y: 0, key: 50 }
  let drawn = ""
  /** How far it had risen and was turned, the last time it was in the window. */
  let last = { share: 0, look: 0 }

  const spot = () => board.get("streets")
  const wide = () => window.innerWidth > 860
  const isBuilt = (now: Spot) => town !== null && town.from === now.town && town.middle === now.middle
  const best = () => standing.find((one) => one.best)

  /* ---------- what stands on it ---------- */
  const raiseFlags = (now: Spot) => {
    for (const child of [...flags.children]) {
      flags.remove(child)
      if (child instanceof Mesh) child.geometry.dispose()
    }
    const stand = (element: HTMLElement | null, x: number, z: number, height: number, place?: StreetPlace) => {
      if (!element) return
      const group = new Group()
      const pole = new Mesh(poleShape, ink)
      pole.castShadow = true
      group.add(pole)
      if (place) group.add(new Mesh(dotShape, place.best ? yellow : ink))
      group.position.set(x, 1, z)
      flags.add(group)
      standing.push({ root: group, pole, element, best: Boolean(place?.best), lowest: height, height, aside: 0 })
    }
    standing = []
    for (const place of now.places) {
      stand(now.labels.querySelector<HTMLElement>(`[data-place="${CSS.escape(place.id)}"]`), place.x, place.y, POLES.place, place)
      if (!place.exact) flags.add(roughSpot(place.x, place.y, now.roughly, soft))
    }
    stand(now.labels.querySelector<HTMLElement>("[data-school]"), 0, 0, POLES.school)
    const chosen = best()
    if (chosen) holder.position.copy(chosen.root.position)
    arranged = drawn = ""
  }

  const build = async (now: Spot) => {
    building = now
    const started = await createTown(stage, now, step)
    if (building !== now) return started.dispose()
    await stage.prepare(started.model)
    if (building !== now) return started.dispose()
    building = null
    const first = !town
    if (town) {
      root.remove(town.built.model)
      town.built.dispose()
    }
    town = { built: started, from: now.town, middle: now.middle }
    root.add(started.model)
    risen = stage.still || (first && now.view.getBoundingClientRect().bottom < 0) ? 1 : 0
    arranged = drawn = ""
    stage.refresh()
  }

  /* ---------- where it stands ---------- */
  const point = new Vector3()
  const rim = Array.from({ length: 24 }, (_, i) => (i / 24) * PI * 2).flatMap((turn) =>
    [0, -18].map((y) => new Vector3(cos(turn) * (TABLE_REACH + 5), y, sin(turn) * (TABLE_REACH + 5))),
  )
  /**
   * The size and height at which the whole table fills the canvas when that's in the middle of the window,
   * and the pixels for each key unit. A key that stands far back needs more room above the table.
   */
  const fit = (box: Place) => {
    const [width, height] = [box.right - box.left, box.bottom - box.top]
    const chosen = best()?.root.position
    const name = [round(width), round(height), window.innerHeight, chosen?.x, chosen?.z].join()
    if (fitted.for === name) return fitted
    const flagsOnly = fitWith(box, wide() ? 46 : 40)
    const key = wide() ? 52 : 42
    if (!chosen) return (fitted = { for: name, ...flagsOnly, key })
    /** How far its foot is below the top of the canvas. */
    const foot = ({ scale, y }: { scale: number; y: number }) => {
      const { left, top } = centred(box)
      const trial = new Object3D()
      trial.rotation.set(0.74, -0.1, 0)
      trial.position.copy(stage.at(left + width / 2, top + y, BEHIND))
      trial.scale.setScalar(scale)
      trial.updateMatrixWorld(true)
      return stage.onScreen(trial.localToWorld(chosen.clone())).y - top - EDGE
    }
    const short = key * KEY_REACH - foot(flagsOnly)
    const roomy = short > 0 ? fitWith(box, (wide() ? 46 : 40) + min(short, height * 0.14)) : flagsOnly
    // Whatever is still missing makes the key a little smaller.
    return (fitted = { for: name, ...roomy, key: clamp(foot(roomy) / KEY_REACH, key * 0.6, key) })
  }
  /** Fills the canvas but for this much room above. */
  const fitWith = (box: Place, above: number) => {
    const [width, height] = [box.right - box.left, box.bottom - box.top]
    const { left, top } = centred(box)
    const [roomWide, roomHigh] = [width * (wide() ? 0.95 : 0.97), height - above - 26]
    const middle = top + above + roomHigh / 2
    const trial = new Object3D()
    trial.rotation.x = 0.74
    let scale = 0.3
    let y = middle
    for (let i = 0; i < 6; i++) {
      trial.position.copy(stage.at(left + width / 2, y, BEHIND))
      trial.scale.setScalar(scale)
      trial.updateMatrixWorld(true)
      const seen = rim.map((point) => stage.onScreen(trial.localToWorld(point.clone())))
      const [low, high] = [min(...seen.map((at) => at.y)), max(...seen.map((at) => at.y))]
      const across = max(...seen.map((at) => at.x)) - min(...seen.map((at) => at.x))
      scale *= min(roomWide / across, roomHigh / (high - low))
      y += middle - (low + high) / 2
    }
    return { scale, y: y - top }
  }

  const pose = (box: Place, share: number, look: number) => {
    const fitting = fit(box)
    let { scale } = fitting
    let middle = box.top + fitting.y
    root.rotation.set(lerp(1.5, 0.74, smooth(share)), lerp(0.42, -0.1, share) + look * 0.14, 0)
    const stand = () => {
      root.position.copy(stage.at((box.left + box.right) / 2, middle, BEHIND))
      root.scale.setScalar(scale)
      root.updateMatrixWorld(true)
      const seen = rim.map((edge) => stage.onScreen(root.localToWorld(point.copy(edge))).y)
      return [min(...seen), max(...seen)]
    }
    // From straight above, or low in the window, the table looks higher than its canvas. It never runs out of it.
    const [top, bottom] = [box.top + EDGE, box.bottom - EDGE]
    let [high, low] = stand()
    for (let i = 0; i < 3 && (high < top - 1 || low > bottom + 1); i++) {
      scale *= min(1, (bottom - top) / (low - high))
      ;[high, low] = stand()
      middle += max(0, top - high) - max(0, low - bottom)
      ;[high, low] = stand()
    }
    holder.scale.setScalar(fitted.key / scale)
    holder.rotation.set(-0.32, 0.75 - root.rotation.y, 0.14)
  }

  /* ---------- the words ---------- */
  /** Where the words of something go in the canvas, for a pole of this height. */
  const wordsAt = ({ root: group, best: isBest }: Standing, { width, height }: Label, pole: number, aside: number, box: Place): Box => {
    const foot = stage.onScreen(group.localToWorld(point.set(0, isBest ? 0 : pole, 0)))
    // The best one's words stand beside the key.
    const beside = fitted.key * KEY_HALF + SPACE + 1
    const x = isBest ? foot.x + (aside < 0 ? -beside - width : beside) : foot.x - width / 2 + aside
    const y = foot.y - height - (isBest ? 8 : 0)
    return { x: clamp(x - box.left, 6, box.right - box.left - width - 6), y: y - box.top, width, height }
  }
  const sizeOf = ({ element }: Standing): Label => ({ width: element.offsetWidth, height: element.offsetHeight })

  /**
   * Finds every flag a height at which it covers nothing: not another flag, the school's name, the
   * credit or the key. It's tried from each side the model is seen from, so nothing has to move later.
   */
  const arrange = (now: Spot, box: Place) => {
    const name = [fitted.for, standing.map(({ element }) => element.offsetWidth).join()].join("|")
    if (arranged === name) return
    arranged = name
    const still = centred(box)
    const sides: [share: number, look: number][] = stage.still
      ? [[1, 0]]
      : [
          [1, 0],
          [1, -0.5],
          [1, 0.5],
          [0.8, 0],
          [0.65, 0],
        ]
    const credit = now.labels.querySelector<HTMLElement>("[data-credit]")
    const blocked: Box[][] = sides.map(() =>
      credit ? [{ x: credit.offsetLeft, y: credit.offsetTop, width: credit.offsetWidth, height: credit.offsetHeight }] : [],
    )
    const from = <T>(look: (side: number) => T) =>
      sides.map(([share, turn], side) => {
        pose(still, share, turn)
        return look(side)
      })

    const place = (one: Standing) => {
      const size = sizeOf(one)
      const shifts = one.best ? [1, -1] : [0, size.width * 0.38, size.width * -0.38]
      const options = Array.from({ length: one.best ? 1 : POLES.tries }, (_, i) => one.lowest + i * POLES.step).flatMap((height) =>
        shifts.map((aside) => ({ height, aside })),
      )
      const boxes = from(() => options.map(({ height, aside }) => wordsAt(one, size, height, aside, still)))
      const isClear = (option: number, side: number) => boxes[side][option].y >= 4 && !blocked[side].some((other) => overlap(boxes[side][option], other))
      /** From how many sides it's clear, the first ones counting most. */
      const clear = options.map((_, option) => {
        const covered = sides.findIndex((_, side) => !isClear(option, side))
        return covered < 0 ? sides.length : covered
      })
      const chosen = clear.indexOf(max(...clear))
      Object.assign(one, options[chosen])
      blocked.forEach((others, side) => others.push(boxes[side][chosen]))
    }

    const chosen = best()
    if (chosen) {
      // The key first, so its own words go to the side that has room for them.
      const size = fitted.key
      from((side) => {
        const foot = stage.onScreen(chosen.root.localToWorld(point.set(0, 0, 0)))
        blocked[side].push({
          x: foot.x - still.left - size * KEY_HALF,
          y: foot.y - still.top - size * KEY_REACH,
          width: size * KEY_HALF * 2,
          height: size * KEY_REACH,
        })
      })
      place(chosen)
    }
    // The nearest to you first: those have the least room above them.
    pose(still, 1, 0)
    const depth = new Map(standing.map((one) => [one, one.root.getWorldPosition(new Vector3()).y]))
    const school = standing.find(({ element }) => "school" in element.dataset)
    if (school) place(school)
    for (const one of standing.toSorted((a, b) => depth.get(a)! - depth.get(b)!)) if (one !== chosen && one !== school) place(one)
  }

  const moveWords = (box: Place, shown: number) => {
    for (const one of standing) {
      const { element, pole, height, aside } = one
      const words = wordsAt(one, sizeOf(one), height, aside, box)
      pole.visible = !one.best
      pole.scale.y = max(0.01, height * shown)
      pole.position.y = (height * shown) / 2
      element.style.transform = `translate(${words.x.toFixed(1)}px,${(words.y + (1 - shown) * 20).toFixed(1)}px)`
      element.style.opacity = String(shown)
      element.style.pointerEvents = shown > 0.6 ? "" : "none"
    }
  }

  /** How far down the window the panel's top is once everything stands: when all of the panel can be seen, or it's nearly at the top. */
  const reached = (view: HTMLElement) => clamp(1 - view.offsetHeight / window.innerHeight, 0.22, 0.5)
  const hasKey = () => {
    const now = spot()
    return Boolean(now && isBuilt(now) && best())
  }

  return {
    redraw: () => {
      drawn = ""
    },
    /** Follows what the section shows. */
    update: () => {
      const now = spot()
      if (!now) return
      const onItsWay = building?.town === now.town && building.middle === now.middle
      // Leaving the page stops it halfway, which is no error.
      if (!isBuilt(now) && !onItsWay) build(now).catch(() => {})
      raiseFlags(now)
      stage.kick()
    },
    hasKey,
    /** How far the scroll has brought the key here. It's there a little before the streets have risen. */
    arrived: () => {
      const now = spot()
      if (!now) return 0
      const screen = window.innerHeight
      return between(-now.view.getBoundingClientRect().top, screen * -0.95, screen * -(reached(now.view) + 0.14))
    },
    /** Where the renter's key stands. */
    key: (): Pose => {
      const box = spot()!.canvas.getBoundingClientRect()
      pose(stage.still ? centred(box) : box, last.share, last.look)
      return { ...poseOf(key, stage), shade: 0, wall: -60 }
    },
    /** One frame. `arrived`: the renter's key has reached its place. */
    step: (seconds: number, arrived: boolean, look: number, changed: boolean) => {
      const now = spot()
      if (!now || !town) return false
      const { box: onPage, paint } = pictureOf(now.canvas)
      if (!inWindow(onPage, 60)) return false
      const box = stage.still ? centred(onPage) : onPage
      const screen = window.innerHeight
      const until = reached(now.view)
      const share = stage.still ? 1 : between(-now.view.getBoundingClientRect().top, screen * -min(0.96, until + 0.6), screen * -until)
      if (risen < 1) risen = min(1, risen + seconds / RISES)
      holder.visible = arrived && hasKey()

      const state = [onPage.left, stage.still || onPage.top, onPage.right, onPage.bottom - onPage.top, share, look.toFixed(4), risen, holder.visible].join()
      if (state === drawn && !changed) return false
      fit(box)
      arrange(now, box)
      town.built.rise(min(share * 1.15, risen))
      last = { share, look }
      pose(box, share, look)
      moveWords(box, isBuilt(now) ? clamp((share - 0.45) * 3) * clamp(risen * 2) : 0)
      const [width, height] = [box.right - box.left, box.bottom - box.top]
      const centre = stage.at(box.left + width / 2, box.top + height * 0.52)
      if (stage.draw({ box, groups: [root], centre, reach: min(width, height * 1.3) * 0.6, light: LIGHT, softness: 4, paint })) drawn = state
      return risen < 1
    },
  }
}
