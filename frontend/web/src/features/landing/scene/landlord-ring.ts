import { Color, Group, type Object3D, Quaternion, Vector3 } from "three"
import type { SceneBoard, Spots } from "../scene-board"
import { createHook, HOOK_DEPTH, inMetal, sized } from "./hardware"
import { createLandlordKeys, type Hand, type Hanging, NO_PULL, type Pull } from "./landlord-keys"
import type { Materials } from "./materials"
import { abs, asin, atan2, ceil, clamp, closing, cos, hypot, lerp, max, min, PI, round, sign, sin, smooth } from "./maths"
import { inWindow, pictureOf } from "./picture"
import { createRentTag } from "./rent-tag"
import { type Box, type Stage, STUDIO } from "./stage"
import { type Pose, poseOf, turned } from "./travelling-key"

/*
 * The landlord's keys: thrown in as the section opens, hung on a hook, and from then on they answer.
 * One key is one open bed, and the tag is the rent. Lengths are in key units and the hook is the origin.
 */

const MOST_BEDS = 8
const LIGHT = { ...STUDIO, sun: { x: -0.62, y: 0.8, z: 1 } }
/** How much of the scroll the way in takes, as shares of the window's height, and how closely it follows. */
const WAY_IN = { from: 1.14, over: 0.68, follows: 8 }
/** From here on it hangs. */
const HUNG = 0.965
/** From the ring to the tip of the longest key. */
const KEY_LENGTH = 2.45
/** The middle of the set, around which it turns on its way. */
const MIDDLE = new Vector3(0, -1.15, 0.1)
/** A new amount rolls onto the tag this quickly. */
const ROLLS = 13
/** Frames without any movement before it stops being drawn. */
const CALM = 14

/** In from past the right edge, by you, once around, over the tip of the hook, and down onto it. */
function wayIn(share: number, from: Vector3) {
  const bend = new Vector3(min(2.6, from.x * 0.45), 2.3, 2.7)
  const above = new Vector3(0.02, 0.38, 0.62)
  if (share < 0.72) {
    const time = share / 0.72
    const along = 1 - (1 - time) ** 1.7
    const left = 1 - along
    const turning = 1 - smooth(time)
    const at = from
      .clone()
      .multiplyScalar(left * left)
      .addScaledVector(bend, 2 * left * along)
      .addScaledVector(above, along * along)
    return { at, turn: [turning * 0.75, turning * -5.4, turning * -1.5] as const }
  }
  if (share < 0.87) {
    const left = 1 - smooth((share - 0.72) / 0.15)
    return { at: new Vector3(above.x * left, above.y, above.z * left), turn: [0, 0, 0] as const }
  }
  return { at: new Vector3(0, above.y * (1 - min(1, (share - 0.87) / 0.1) ** 2), 0), turn: [0, 0, 0] as const }
}

/** A key that has left the ring: in the hand, or falling. */
interface Loose {
  piece: Hanging
  inHand: boolean
  thrown: boolean
  speed: Vector3
  turning: Vector3
}

interface Held extends Hand {
  /** How far along the key it's held. */
  along: number
  x: number
  y: number
  speedX: number
  speedY: number
  time: number
}

type Spot = Spots["landlords"]

export function createLandlordRing(stage: Stage, board: SceneBoard, materials: Materials, { renter, plain }: { renter: Object3D; plain: () => Object3D }) {
  const root = new Group()
  root.name = "landlord keys"
  /** What flies in: everything but the hook. */
  const flying = new Group()
  root.add(createHook(materials), flying)
  stage.add(root)

  const tag = createRentTag(materials)
  const set = createLandlordKeys(materials, sized(tag.object, 0.92))
  const { swing, rentTag, pieces } = set
  flying.add(set.core)

  const tinted = <T extends Materials["brass" | "steel"]>(metal: T, colour: number, roughness: number) => {
    const copy = metal.clone()
    copy.color = new Color(colour)
    copy.roughness = roughness
    return copy
  }
  const { brass, steel } = materials
  const old = tinted(brass, 0xa98455, 0.42)
  const metals = [brass, steel, brass, old, tinted(steel, 0xb4bbc8, 0.34), brass, steel, old]
  const renterModel = sized(renter, 0.8)
  let loose: Loose[] = []

  let count = 0
  let rent = 0
  let shownRent = 0
  let seen = false
  let landed = stage.still
  /** How far in it has come. */
  let come = stage.still ? 1 : 0
  let calm = 0
  let held: Held | null = null
  /** The landlord has taken the renter's key off or put it on, so it no longer waits for the one that travels. */
  let ownRenter = false
  const hook = { x: 0, y: 0, unit: 100 }
  const box = { width: 0, height: 0, left: 0, top: 0 }
  /** Where the ring is on its way, and how it was moving a frame ago. */
  const at = new Vector3()
  const middle = new Vector3()
  let before: { at: Vector3; speed: Vector3; turn: readonly [number, number, number]; spinSpeed: number } | null = null

  const spot = () => board.get("landlords")
  const wide = () => window.innerWidth > 940
  const wake = () => {
    calm = 0
    stage.kick()
  }

  /** Where the hook goes: at the top of the room left for it. */
  const measure = ({ middle: space }: Spot) => {
    const room = space.getBoundingClientRect()
    hook.unit = wide() ? min(room.width / (window.innerWidth < 1420 ? 3.2 : 2.95), room.height / 3.62, 340) : min(room.width / 2.72, room.height / 3.7, 170)
    hook.x = room.left + room.width * (wide() ? 0.5 : 0.53)
    hook.y = room.top + hook.unit * 0.6
  }

  /* ---------- one key for each open bed ---------- */
  const takeOff = (piece: Hanging) => pieces.splice(pieces.indexOf(piece), 1)
  const hangKey = () => {
    const first = !set.renter()
    const piece = first
      ? set.hangUp("renter", renterModel, { length: 2.3, mass: 1.3 })
      : set.hangUp("key", sized(inMetal(plain(), metals[set.keys().length % metals.length]), 1.04), {})
    pieces.push(piece)
    count++
    set.spread()
    return piece
  }
  const follow = (beds: number, byHand: boolean) => {
    const alive = byHand && seen && !stage.still
    while (count < beds) {
      const piece = hangKey()
      if (byHand && piece.name === "renter") ownRenter = true
      const button = spot()?.bedsControl.querySelector<HTMLElement>("button:last-of-type")?.getBoundingClientRect()
      if (alive && landed && button) {
        const [x, y] = [(button.left + button.width / 2 - hook.x) / hook.unit, -(button.top + button.height / 2 - hook.y) / hook.unit]
        piece.hop = { time: 0, lasts: clamp(0.5 + hypot(x, y) * 0.035, 0.5, 0.68), x, y }
      } else Object.assign(piece, piece.rest)
    }
    while (count > beds) {
      const keys = set.keys()
      const piece = keys.findLast(({ name }) => name !== "renter") ?? keys[0]
      count--
      if (byHand && piece.name === "renter") ownRenter = true
      takeOff(piece)
      if (alive) {
        // Lifted towards you, then it falls.
        const speed = new Vector3(0.5 + set.chance() * 0.5, 2.5, 2.2)
        loose.push({ piece, inHand: false, thrown: false, speed, turning: new Vector3(2.4, 5 + set.chance() * 2, 1.4 + set.chance()) })
        swing.sideSpeed += 0.7
        for (const other of pieces) other.sideSpeed += set.chance() * 0.8
      } else set.core.remove(piece.pivot)
      set.spread()
    }
    rentTag.turned = count ? 0 : PI
    if (!count) tag.printBack(true)
    if (stage.still) {
      set.settle()
      tag.printBack(!count)
    }
    calm = 0
  }

  const update = () => {
    const now = spot()
    if (!now) return
    const first = rent === 0
    if (now.rent !== rent) {
      const by = clamp((now.rent - rent) / 500, -1, 1)
      if (!first) {
        rentTag.sideSpeed += by * 0.9 + sign(by) * 0.35
        rentTag.spinSpeed += by * 3 + sign(by) * 1.2
        rentTag.leanSpeed += 0.5
        swing.sideSpeed += by * 0.25
      }
      rent = now.rent
      if (first || stage.still) shownRent = rent
    }
    if (now.beds !== count) follow(now.beds, !first)
    if (first) set.settle()
    listen(now)
    wake()
  }

  /* ---------- one frame ---------- */

  /** How hard the way in is pulling at the keys. */
  const pulled = (seconds: number, way: ReturnType<typeof wayIn>, turn: Quaternion): Pull => {
    const pull = { ...NO_PULL }
    const speed = new Vector3()
    let spinSpeed = 0
    if (before && seconds > 0.001) {
      speed.copy(way.at).sub(before.at).divideScalar(seconds)
      spinSpeed = (way.turn[1] - before.turn[1]) / seconds
      pull.x = clamp((speed.x - before.speed.x) / seconds, -46, 46) * 0.55
      pull.z = clamp((speed.z - before.speed.z) / seconds, -46, 46) * -0.3
      pull.spin = clamp(-(spinSpeed - before.spinSpeed) / seconds, -60, 60) * 0.35
    }
    before = { at: way.at, speed, turn: way.turn, spinSpeed }
    if (landed && hook.y < window.innerHeight) pull.x += clamp(stage.scrollSpeed() * 0.05, -2.5, 2.5) * 0.5
    const down = new Vector3(0, -1, 0).applyQuaternion(turn.clone().invert())
    pull.down = { side: atan2(down.x, max(0.15, -down.y)) * 0.85, lean: clamp(asin(clamp(down.z, -1, 1)), -0.9, 0.9) * 0.85 }
    return pull
  }

  const hopOn = (seconds: number) => {
    let busy = false
    for (const piece of pieces) {
      if (!piece.hop) continue
      busy = true
      piece.hop.time += seconds
      if (piece.hop.time < piece.hop.lasts) continue
      const { rest } = piece
      Object.assign(piece, {
        hop: null,
        side: rest.side + 0.5,
        sideSpeed: -1.5,
        lean: rest.lean + 0.12,
        leanSpeed: -1.2,
        spin: rest.spin,
        spinSpeed: 2.2,
        along: rest.along + 0.25,
        alongSpeed: 0,
        depth: rest.depth,
      })
      swing.sideSpeed -= 0.85
      swing.spinSpeed += 0.8
      for (const other of pieces) {
        if (other === piece || other.hop) continue
        other.sideSpeed -= 0.55 / other.mass + set.chance() * 0.25
        other.spinSpeed += set.chance() * 1.4
      }
    }
    return busy
  }

  const fall = (seconds: number) => {
    for (const key of [...loose]) {
      if (key.inHand) continue
      const { position, rotation } = key.piece.pivot
      key.speed.y -= 30 * seconds
      position.addScaledVector(key.speed, seconds)
      rotation.set(rotation.x + key.turning.x * seconds, rotation.y + key.turning.y * seconds, rotation.z + key.turning.z * seconds)
      if (position.y > -7) continue
      set.core.remove(key.piece.pivot)
      loose = loose.filter((other) => other !== key)
    }
    return loose.length > 0
  }

  const show = (canvas: HTMLCanvasElement, on: boolean) => {
    seen = on
    canvas.style.visibility = on ? "visible" : "hidden"
  }

  const step = (seconds: number) => {
    const now = spot()
    if (!now) return false
    measure(now)
    const section = now.section.getBoundingClientRect()
    const screen = window.innerHeight
    if (section.top >= screen * 1.5 || section.bottom <= -40) {
      if (seen) show(now.canvas, false)
      if (!stage.still && section.top > 0) come = 0
      landed = come >= HUNG
      before = null
      return false
    }
    if (!seen) {
      show(now.canvas, true)
      calm = 0
    }
    if (stage.still) {
      flying.position.set(0, 0, HOOK_DEPTH)
      set.settle()
      set.pose()
      tag.print(rent)
      return false
    }

    let busy = false
    const to = clamp((WAY_IN.from - hook.y / screen) / WAY_IN.over)
    const left = to - come
    if (abs(left) > 0.0004) {
      come += left * closing(seconds, WAY_IN.follows)
      busy = true
    } else come = to
    const start = new Vector3((stage.size.width * 1.04 + 1.5 * hook.unit - hook.x) / hook.unit, (hook.y - screen * 0.2) / hook.unit + 1.1, 1.2)
    const way = wayIn(come, start)
    const turn = turned(...way.turn)
    at.copy(way.at)
    flying.position
      .copy(at)
      .add(MIDDLE)
      .sub(MIDDLE.clone().applyQuaternion(turn))
    flying.position.z += HOOK_DEPTH
    flying.quaternion.copy(turn)
    middle.set(0, -0.31, 0).applyQuaternion(turn).add(flying.position)

    if (come >= HUNG !== landed) {
      landed = !landed
      if (landed) {
        set.knock(clamp(0.75 + abs(left) * 3, 0.75, 1.35), -1)
        calm = 0
      }
    }
    // The tag arrives showing its back, and turns to you as it settles.
    if (count) {
      rentTag.turned = lerp(-PI * 1.15, 0, smooth(clamp((come - 0.62) / 0.3)))
      if (cos(rentTag.spin) > 0.3) tag.printBack(false)
    }
    busy = hopOn(seconds) || busy
    const swinging = set.step(seconds, pulled(seconds, way, turn), landed, held)
    busy = fall(seconds) || busy
    set.pose()
    if (shownRent !== rent) {
      const difference = rent - shownRent
      shownRent = abs(difference) < 2 ? rent : shownRent + difference * closing(seconds, ROLLS)
      busy = true
    }
    tag.print(shownRent)
    calm = busy || held || swinging > 0.045 ? 0 : calm + 1
    return calm < CALM
  }

  /* ---------- drawing: a canvas just large enough, which comes along on the way in ---------- */

  /** How far to the right of the hook a key and its shadow reach now, in key units. */
  const swungOut = () =>
    pieces.reduce((far, piece) => {
      if (piece.hop) return far
      const height = HOOK_DEPTH + piece.depth + at.z + max(0, sin(piece.lean)) * KEY_LENGTH
      return max(far, at.x + set.spot(piece).x + sin(piece.side) * KEY_LENGTH + 0.3 - LIGHT.sun.x * height)
    }, 0)

  const place = (now: Spot) => {
    const { unit, x, y } = hook
    const button = now.bedsControl.querySelector<HTMLElement>("button:last-of-type")?.getBoundingClientRect()
    const card = now.card.getBoundingClientRect()
    const left = wide() ? min((button?.right ?? 0) - (button?.width ?? 0) - 24, x - unit * 2.3) : 0
    // A key in the hand can be carried over the card.
    const apart = held !== null || loose.some(({ thrown }) => thrown)
    const hanging = card.left + min(card.width * 0.42, unit)
    // When it lands the keys swing further than they hang. In steps, so the canvas isn't made anew for every picture.
    const swung = hanging + max(0, ceil((x + swungOut() * unit - hanging) / 48)) * 48
    const right = wide() && !apart ? min(swung, stage.size.width) : stage.size.width
    return { left, top: y - unit * 0.9, width: round(right - left), height: round(unit * (wide() ? 4.8 : 4.3)) }
  }

  /** On the way in it's around the ring, and always around the hook, which is on the wall from the start. */
  const placeNow = (hung: ReturnType<typeof place>) => {
    const settled = smooth(clamp((come - 0.5) / 0.45))
    if (settled === 1) return hung
    const { unit, x, y } = hook
    const { width, height, distance } = stage.size
    // Whichever way it's turned, no key reaches further than this from the middle of the ring.
    const nearer = distance / (distance - (at.z + HOOK_DEPTH) * unit)
    const reach = unit * 2.9 * nearer
    const ringX = width / 2 + (x + middle.x * unit - width / 2) * nearer
    const ringY = height / 2 + (y - middle.y * unit - height / 2) * nearer
    const knob = unit * 0.45
    const left = min(lerp(ringX - reach, hung.left, settled), x - knob)
    const right = min(width, max(lerp(ringX + reach, hung.left + hung.width, settled), x + knob))
    // What's far outside the window can't be seen.
    const top = max(height * -0.2, min(lerp(ringY - reach, hung.top, settled), y - knob))
    const bottom = min(height * 1.2, max(lerp(ringY + reach, hung.top + hung.height, settled), y + knob))
    // In steps, so the canvas isn't made anew for every picture.
    const step = (length: number) => max(1, ceil(length / 48)) * 48
    return { left, top, width: step(right - left), height: step(bottom - top) }
  }

  const draw = () => {
    const now = spot()
    if (!now || !seen || calm >= CALM) return
    const { unit } = hook
    const { height } = stage.size
    const next = placeNow(place(now))
    if (next.width !== box.width || next.height !== box.height) {
      now.canvas.style.width = `${next.width}px`
      now.canvas.style.height = `${next.height}px`
    }
    Object.assign(box, next)
    const air = now.air.getBoundingClientRect()
    now.canvas.style.transform = `translate(${(box.left - air.left).toFixed(1)}px,${(box.top - air.top).toFixed(1)}px)`

    // Without motion it's drawn as if the section stood in the middle of the window, whatever the scroll.
    const { box: onPage, paint } = pictureOf(now.canvas)
    const shift = stage.still ? (height - box.height) / 2 - onPage.top : 0
    const view: Box = { left: onPage.left, right: onPage.right, top: onPage.top + shift, bottom: onPage.bottom + shift }
    root.position.copy(stage.at(hook.x, hook.y + shift))
    root.scale.setScalar(unit)
    const ends = smooth(clamp((come - 0.55) / 0.4))
    const centre = stage.at(
      lerp(hook.x + middle.x * unit, hook.x, ends),
      lerp(hook.y - (middle.y + 0.31) * unit, hook.y, ends) + unit * 1.35 + shift,
    )
    centre.z = lerp(at.z * unit, 0, ends)
    const drawn = stage.draw({
      box: view,
      groups: [root],
      centre,
      reach: unit * (loose.length || pieces.some(({ hop }) => hop) ? 3 : 2.45),
      light: LIGHT,
      wallZ: 0,
      shade: 0.62 * smooth(clamp((come - 0.6) / 0.38)),
      softness: 6,
      shadowColour: "#000000",
      paint,
    })
    if (drawn && stage.still) calm = CALM
  }

  /* ---------- hands on, for a mouse ---------- */

  const inUnits = ({ clientX, clientY }: PointerEvent) => ({ x: (clientX - hook.x) / hook.unit, y: -(clientY - hook.y) / hook.unit })
  /** The piece under the pointer, and how far along it. */
  const find = (event: PointerEvent) => {
    if (!landed || !seen) return null
    const { x, y } = inUnits(event)
    let best: { piece: Hanging; along: number } | null = null
    let nearest = 0.3
    for (const piece of pieces.toSorted((a, b) => b.rest.depth - a.rest.depth)) {
      if (piece.hop) continue
      const from = set.spot(piece)
      const [downX, downY] = [sin(piece.side), -cos(piece.side)]
      const along = clamp((x - from.x) * downX + (y - from.y) * downY, 0.05, piece.length)
      const half = piece === rentTag ? 0.42 : along < 0.7 ? 0.24 : 0
      const distance = hypot(x - from.x - downX * along, y - from.y - downY * along) - half
      if (distance >= nearest - (best ? 0.06 : 0)) continue
      nearest = distance
      best = { piece, along }
    }
    return best
  }

  let listening: HTMLElement | null = null
  function listen({ section, rentControl, bedsControl }: Spot) {
    if (listening === section || stage.still || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return
    listening = section
    const { signal } = stage
    const onControl = (event: Event) => (event.target as Element).closest("button, input, a, label") !== null
    let last = { x: 0, y: 0 }

    const drag = (event: PointerEvent) => {
      const hand = held
      if (!hand) return
      const { x, y } = inUnits(event)
      const seconds = max(0.008, (event.timeStamp - hand.time) / 1000)
      hand.speedX = lerp(hand.speedX, (x - hand.x) / seconds, 0.5)
      hand.speedY = lerp(hand.speedY, (y - hand.y) / seconds, 0.5)
      Object.assign(hand, { x, y, time: event.timeStamp })
      const { piece } = hand
      if (!hand.off) {
        const from = set.spot(piece)
        hand.side = clamp(atan2(x - from.x, -(y - from.y)), -1.6, 1.6)
        if (piece !== rentTag && hypot(x - from.x, y - from.y) > hand.along + 0.62) {
          hand.off = true
          if (piece.name === "renter") ownRenter = true
          piece.pivot.rotation.set(-0.1, piece.spin, piece.side, "ZXY")
          takeOff(piece)
          loose.push({ piece, inHand: true, thrown: false, speed: new Vector3(), turning: new Vector3() })
          count--
          set.spread()
          swing.sideSpeed += (x - from.x) * 0.5
          for (const other of pieces) other.sideSpeed += set.chance() * 1.2
          rentTag.turned = count ? 0 : PI
          if (!count) tag.printBack(true)
          spot()?.onBeds(count)
        }
      }
      if (hand.off) piece.pivot.position.set(x - sin(piece.side) * hand.along * 0.8, y + cos(piece.side) * hand.along * 0.8, 0.7)
      wake()
    }
    const letGo = () => {
      const hand = held
      if (!hand) return
      held = null
      section.classList.remove("l-holding", "l-can-grab")
      const key = loose.find(({ piece }) => piece === hand.piece)
      if (hand.off && key) {
        const { piece } = key
        // Let go near the ring, it goes back on.
        if (hypot(piece.pivot.position.x, piece.pivot.position.y + 0.3) < 0.75 && count < MOST_BEDS) {
          loose = loose.filter((other) => other !== key)
          pieces.push(piece)
          count++
          set.spread()
          Object.assign(piece, { sideSpeed: 0, leanSpeed: 1, spinSpeed: 2, along: piece.rest.along, depth: piece.rest.depth })
          set.knock(0.5, 1)
          spot()?.onBeds(count)
        } else {
          Object.assign(key, { inHand: false, thrown: true })
          key.speed.set(clamp(hand.speedX, -6, 6), clamp(hand.speedY, -5, 5), 1)
          key.turning.set(1.6, 4, clamp(hand.speedX, -4, 4) + 1)
        }
      }
      wake()
    }

    section.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType !== "mouse" || held) return
        const found = onControl(event) ? null : find(event)
        section.classList.toggle("l-can-grab", found !== null)
        if (found) {
          // Brushing past makes it swing.
          const { piece } = found
          const across = clamp((event.clientX - last.x) / 26, -1, 1)
          piece.sideSpeed += (across * 1.5) / piece.mass
          piece.spinSpeed += across * 3
          piece.leanSpeed += clamp((event.clientY - last.y) / 34, -1, 1) * 0.5
          wake()
        }
        last = { x: event.clientX, y: event.clientY }
      },
      { passive: true, signal },
    )
    section.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button || event.pointerType !== "mouse" || onControl(event)) return
        const found = find(event)
        if (!found) return
        // Or the browser starts to select the text around it.
        event.preventDefault()
        held = { piece: found.piece, along: found.along, side: found.piece.side, off: false, ...inUnits(event), speedX: 0, speedY: 0, time: event.timeStamp }
        section.classList.add("l-holding")
        wake()
      },
      { signal },
    )
    window.addEventListener("pointermove", drag, { passive: true, signal })
    for (const end of ["pointerup", "pointercancel", "blur"]) window.addEventListener(end, letGo, { signal })

    // Pointing at a control moves what it controls.
    rentControl.addEventListener(
      "pointerenter",
      () => {
        if (!landed) return
        rentTag.sideSpeed += 0.7
        rentTag.spinSpeed += 2.4
        wake()
      },
      { signal },
    )
    bedsControl.addEventListener(
      "pointerenter",
      () => {
        if (!landed) return
        set.keys().forEach((key, index) => {
          key.sideSpeed += 0.35 + index * 0.16
          key.spinSpeed += set.chance() * 1.6
        })
        wake()
      },
      { signal },
    )
  }


  return {
    update,
    step,
    draw,
    redraw: () => {
      calm = 0
    },
    /** Whether the renter's key is one of them. */
    hasRenters: () => spot() !== null && set.renter() !== null,
    ownRenters: () => ownRenter,
    /** How far the scroll has brought the travelling key to its place on the ring. It waits for a chart just above to be seen. */
    arrived: (chart: number | null) => {
      const now = spot()
      if (!now) return 0
      measure(now)
      const at = hook.y / window.innerHeight
      const from = chart === null ? 1.16 : clamp(at - chart + 0.28, 0.84, 1.16)
      return clamp((from - at) / 0.36)
    },
    /** Where the renter's key hangs. Its own small ring and its shadow are gone well before it gets here. */
    renters: (): Pose => {
      root.position.copy(stage.at(hook.x, hook.y))
      root.scale.setScalar(hook.unit)
      set.pose()
      root.updateMatrixWorld(true)
      return { ...poseOf(renterModel.children[0], stage), ring: -0.25, shade: -0.6, wall: -60 }
    },
    /** The renter's key only shows on the ring once the travelling one has got there. */
    meet: (share: number) => {
      const key = set.renter()
      if (!key) return
      if (ownRenter && share >= 1 && !key.hop) ownRenter = false
      key.pivot.visible = ownRenter || share >= 1
    },
    moving: () => calm < CALM,
    inWindow: () => {
      const now = spot()
      return now !== null && inWindow(now.section.getBoundingClientRect())
    },
  }
}
