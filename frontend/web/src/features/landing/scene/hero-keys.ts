import { Group } from "three"
import type { KeyCuts } from "@/lib/key-cuts"
import { createCarry, type Flight, type Home } from "./carry"
import { createCutter } from "./cutter"
import { createHand } from "./hand"
import { createDoorwayTag, createPlainKey, KeySet } from "./keyring"
import { createMaterials } from "./materials"
import { abs, between, clamp, hypot, lerp, min } from "./maths"
import type { PieceName } from "./outlines"
import { createRenterKey } from "./renter-key"
import { createStage, openSurface } from "./stage"

/** The room the keys take up where they lie, in key units from the ring. landing.css places the still picture by the same numbers. */
const ROOM = { left: 0.76, right: 2.56, top: 0.46, bottom: 2.06 }

/** The keys fly in from the lower left: from this far away, in seconds. */
const FLIGHT = { slide: 1.35, turn: 1.5, z: 420, turnX: 1.2, turnY: 2.4, turnZ: -4.2 }
const easeOut = (share: number) => 1 - (1 - share) ** 4
/** Goes a little too far and comes back. */
const easeOutBack = (share: number) => 1 + (share - 1) ** 2 * (2.25 * (share - 1) + 1.25)

export type SceneState =
  /** The still picture is showing. */
  | "still"
  /** The keys are flying in. */
  | "entering"
  /** They're in their place and can be picked up. */
  | "ready"

export interface HeroKeysOptions {
  /** The space left for the keys beside the headline, and the still picture in it. */
  place: HTMLElement
  picture: HTMLElement
  shadowCanvas: HTMLCanvasElement
  keysCanvas: HTMLCanvasElement
  /** The parts of the page the keys can be picked up and carried on: the hero and the header. */
  surfaces: HTMLElement[]
  cuts: KeyCuts
  /** For people who ask for less motion: the keys can be carried, but nothing moves by itself. */
  still: boolean
  onState: (state: SceneState) => void
  signal: AbortSignal
}

export interface HeroKeys {
  cut: (cuts: KeyCuts) => void
}

/** Lets the page answer clicks and scrolling between two pieces of work. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve))

const loadFonts = () => Promise.allSettled(["700", "750"].map((weight) => document.fonts.load(`${weight} 20px "Funnel Display Variable"`)))

/** Builds the keys in small steps. Null when this browser can't draw them, or the page was left meanwhile. */
export async function startHeroKeys(options: HeroKeysOptions): Promise<HeroKeys | null> {
  const { place, picture, shadowCanvas, keysCanvas, surfaces, cuts, still, onState, signal } = options
  await breathe()
  if (signal.aborted) return null
  const surface = openSurface()
  if (!surface) return null
  let close = surface.close
  const stop = () => {
    close()
    for (const canvas of [shadowCanvas, keysCanvas]) canvas.width = canvas.height = 0
    keysCanvas.removeAttribute("data-carried")
  }
  signal.addEventListener("abort", stop, { once: true })
  const step = async <T>(build: () => T) => {
    await breathe()
    signal.throwIfAborted()
    return build()
  }

  try {
    const fonts = loadFonts()
    let settled: SceneState = "still"
    /** The browser has taken the graphics card away, so the still picture is showing again. */
    let lost = false
    let letGo = () => {}
    const onLost = () => {
      lost = true
      letGo()
      onState("still")
    }
    const onRestored = () => {
      lost = false
      onState(settled)
    }
    const stage = await step(() => createStage(surface, { still, onLost, onRestored }))
    close = stage.dispose
    await step(stage.light)
    const materials = await step(createMaterials)
    // The name is stamped into the key and the tag.
    await fonts
    const brass = await step(() => createPlainKey(materials))
    const steel = await step(() => createRenterKey(materials, cuts))
    const tag = await step(() => createDoorwayTag(materials))
    brass.scale.setScalar(0.98)
    tag.scale.setScalar(0.84)
    const set = await step(
      () =>
        new KeySet<PieceName>(materials, [
          { name: "brass", object: brass, at: 0.42, rest: [0, 0.3, 0.52], depth: -0.16, mass: 1.1 },
          { name: "steel", object: steel.object, at: 1.02, rest: [0, -0.22, 1.06], depth: 0.02, mass: 1 },
          { name: "tag", object: tag, at: -0.42, rest: [0.05, 0.3, -0.16], depth: 0.16, mass: 1.3 },
        ]),
    )
    const root = new Group()
    root.add(set.root)
    stage.add(root)
    const cutter = createCutter(steel, cuts)

    /* ---------- where they lie, and when they can be picked up ---------- */
    const home = (): Home => {
      const box = place.getBoundingClientRect()
      const width = ROOM.left + ROOM.right
      const height = ROOM.top + ROOM.bottom
      const unit = min(box.width / width, box.height / height)
      return {
        x: box.left + (box.width - width * unit) * (window.innerWidth > 860 ? 0.7 : 0.5) + ROOM.left * unit,
        y: box.top + (box.height - height * unit) * 0.5 + ROOM.top * unit,
        unit,
      }
    }
    /** How far the page has been scrolled away from the hero. */
    const leaving = () => {
      const end = keysCanvas.getBoundingClientRect().bottom + window.scrollY
      return between(window.scrollY, 24, end - window.innerHeight * 0.1)
    }
    const flight: Flight = { x: 0, y: 0, z: 0, turnX: 0, turnY: 0, turnZ: 0 }
    let flown = Infinity
    let inView = true
    /** Only at the top of the page, once they have arrived. */
    const canHold = () =>
      settled === "ready" && !lost && inView && leaving() <= 0.02 && abs(flight.x) + abs(flight.y) < 3 && abs(flight.turnZ) + abs(flight.turnY) < 0.08

    const carry = createCarry(stage, {
      set,
      root,
      shadowCanvas,
      keysCanvas,
      home,
      flight,
      middle: { x: (ROOM.right - ROOM.left) / 2, y: (ROOM.bottom - ROOM.top) / 2 },
      canHold,
    })
    const pointer = { x: 0, y: 0 }
    const hand = createHand(stage, {
      carry,
      keysCanvas,
      surfaces,
      canHold,
      onMove: (event, overKeys) => {
        if (still || !inView) return
        pointer.x = event.clientX / window.innerWidth - 0.6
        pointer.y = event.clientY / window.innerHeight - 0.35
        if (!overKeys || carry.inFront()) return
        const quickness = clamp((hypot(event.movementX, event.movementY) - 3) / 14)
        set.knock(clamp(event.movementX / 24, -1, 1) * 0.42, clamp(event.movementY / 34, -1, 1) * 0.25, 0.42 * quickness)
      },
    })
    letGo = hand.letGo

    /* ---------- the way in ---------- */
    const fly = (seconds: number) => {
      if (flown >= FLIGHT.turn) return false
      flown += seconds
      const slide = clamp(flown / FLIGHT.slide)
      const turn = 1 - easeOut(clamp(flown / FLIGHT.turn))
      flight.x = lerp(window.innerWidth * -0.62, 0, easeOut(slide))
      flight.y = lerp(window.innerHeight * 0.75, 0, easeOutBack(slide))
      flight.z = FLIGHT.z * turn
      flight.turnX = FLIGHT.turnX * turn
      flight.turnY = FLIGHT.turnY * turn
      flight.turnZ = FLIGHT.turnZ * turn
      if (flown >= FLIGHT.turn) settle()
      return true
    }
    const settle = () => {
      settled = "ready"
      onState(settled)
    }

    // Everything is drawn once out of sight, so nothing has to be prepared while the keys move.
    await stage.prepare()
    await step(carry.draw)

    const [arrival] = picture.getAnimations()
    const due = Number(arrival?.effect?.getTiming().delay ?? 0) - Number(arrival?.currentTime ?? 0)
    if (arrival && due > 0) {
      await new Promise((resolve) => setTimeout(resolve, due))
      flown = 0
      settled = "entering"
    } else {
      // Too late to fly in. The still picture is in exactly the same place, so nobody sees the change.
      await arrival?.finished.catch(() => null)
    }
    signal.throwIfAborted()

    stage.onFrame((seconds) => {
      const cutting = cutter.step(seconds, still)
      const flying = fly(seconds)
      if (!inView) return cutting || flying
      hand.look()
      const moving = carry.step(seconds, pointer, leaving())
      carry.draw()
      if (settled === "still") settle()
      return moving || cutting || flying || !(still || stage.asleep())
    })
    if (settled === "entering") onState(settled)

    const view = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting
        stage.refresh()
      },
      { rootMargin: "60px" },
    )
    view.observe(shadowCanvas)
    const room = new ResizeObserver(stage.refresh)
    room.observe(place)
    signal.addEventListener("abort", () => {
      view.disconnect()
      room.disconnect()
    })

    return {
      cut: (next) => {
        cutter.to(next)
        stage.kick()
      },
    }
  } catch (error) {
    if (signal.aborted) return null
    signal.removeEventListener("abort", stop)
    stop()
    throw error
  }
}
