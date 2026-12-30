import type { KeyCuts } from "@/lib/key-cuts"
import type { SceneBoard, SpotName } from "../scene-board"
import { createBestFitLock } from "./best-fit-lock"
import { createCashKey } from "./cash-key"
import { createCutter } from "./cutter"
import { createFooterPeg } from "./footer-peg"
import { createHeroKeys, type HeroParts, type SceneState } from "./hero-keys"
import { createInsideView } from "./inside-view"
import { createDoorwayTag, createPlainKey, createSplitRing } from "./keyring"
import { createKindsRow } from "./kinds-row"
import { createLandlordRing } from "./landlord-ring"
import { createMaterials } from "./materials"
import { abs, between, clamp, closing, max } from "./maths"
import { createRenterKey } from "./renter-key"
import { createStage } from "./stage"
import { createStreetsView } from "./streets-view"
import type { Surface } from "./surface"
import { createTraveller, type Stop } from "./travelling-key"

interface LandingSceneOptions extends HeroParts {
  /** What it's all drawn on. It's closed when the page is left. */
  surface: Surface
  /** Where the sections put what they want drawn. */
  board: SceneBoard
  cuts: KeyCuts
  /** For people who ask for less motion: every part shows its finished state, and nothing moves by itself. */
  still: boolean
  onState: (state: SceneState) => void
  /** Every part is there. They're built in the background, after the hero. */
  onBuilt: () => void
  /** A part further down couldn't be built. */
  onBroken: () => void
  signal: AbortSignal
}

export interface LandingScene {
  cut: (cuts: KeyCuts) => void
}

/** The places the renter's key stops at on its way down the page. */
const [CARD, HOUSE, STREETS, CASH, RING] = [1, 2, 3, 4, 5]

/** Lets the page answer clicks and scrolling between two pieces of work. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve))

const loadFonts = () =>
  Promise.allSettled(['700 20px "Funnel Display Variable"', '750 20px "Funnel Display Variable"', '600 20px "Funnel Sans Variable"'].map((font) => document.fonts.load(font)))

/** The key slips under the page before the search and comes out below it, so it never covers a control. */
function maskUnder(top: number, bottom: number, canvasTop: number) {
  const stops: [y: number, seen: number][] = [
    [top - 104, 1],
    [top - 74, 0.82],
    [top - 40, 0.36],
    [top - 16, 0.08],
    [top, 0],
    [bottom, 0],
    [bottom + 16, 0.08],
    [bottom + 40, 0.36],
    [bottom + 74, 0.82],
    [bottom + 104, 1],
  ]
  return `linear-gradient(${stops.map(([y, seen]) => `rgb(0 0 0 / ${seen}) ${Math.round(y - canvasTop)}px`).join()})`
}

/** Builds everything in small steps, the hero first. Null when the page was left meanwhile. */
export async function startLandingScene(options: LandingSceneOptions): Promise<LandingScene | null> {
  const { surface, board, cuts, still, onState, onBuilt, onBroken, signal, shadowCanvas, keysCanvas, surfaces } = options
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
    let onLost = () => onState("still")
    let onRestored = () => {}
    const stage = await step(() => createStage(surface, { still, onLost: () => onLost(), onRestored: () => onRestored() }))
    close = stage.dispose
    await step(stage.light)
    const materials = await step(createMaterials)
    // The name is stamped into the key and the tag.
    await fonts
    const plain = await step(() => createPlainKey(materials))
    const renter = await step(() => createRenterKey(materials, cuts))
    const doorway = await step(() => createDoorwayTag(materials))
    const cutter = createCutter(renter, cuts)
    const models = { plain: () => plain.clone(), doorway: () => doorway.clone(), renter: renter.copy }

    /* ---------- the hero ---------- */
    const hero = await step(() => {
      const [brass, tag] = [models.plain(), models.doorway()]
      brass.scale.setScalar(0.98)
      tag.scale.setScalar(0.84)
      return createHeroKeys(stage, options, materials, { brass, steel: renter.object, tag }, onState)
    })
    onLost = hero.lose
    // Everything is drawn once out of sight, so nothing has to be prepared while the keys move.
    await stage.prepare()
    await step(hero.draw)
    await hero.enter()
    signal.throwIfAborted()

    /* ---------- further down, as each part gets ready ---------- */
    const lock = createBestFitLock(stage, board)
    const cash = createCashKey(stage, board)
    await step(stage.lightPaper)
    const inside = await step(() => createInsideView(stage, board, models))
    let streets: ReturnType<typeof createStreetsView> | null = null
    let kinds: Awaited<ReturnType<typeof createKindsRow>> | null = null
    let ring: ReturnType<typeof createLandlordRing> | null = null
    let footer: ReturnType<typeof createFooterPeg> | null = null

    const screen = () => window.innerHeight
    /** How far below the top of the window it starts, in windows. */
    const topOf = (element: Element | undefined) => (element ? element.getBoundingClientRect().top / screen() : null)
    const stops: Stop[] = [
      { pose: hero.renters, arrived: () => 0 },
      {
        here: lock.here,
        pose: lock.pose,
        arrived: () => {
          const places = board.get("places")
          if (!places) return 0
          const top = places.section.getBoundingClientRect().top + window.scrollY
          return between(window.scrollY, 24, top - screen() * 0.1)
        },
        way: { y: -40, z: 60 },
        moving: lock.moving,
      },
      {
        here: inside.hasBed,
        pose: inside.bed,
        arrived: () => {
          const section = board.get("house")?.section
          return section ? between(-section.getBoundingClientRect().top, -screen() * 0.42, (section.offsetHeight - screen()) * 0.42) : 0
        },
        way: { x: 40, z: 120 },
      },
      {
        here: () => streets?.hasKey() ?? false,
        pose: () => streets!.key(),
        arrived: () => streets?.arrived() ?? 0,
        way: { x: 60, z: 120 },
      },
      {
        here: cash.here,
        pose: cash.pose,
        arrived: () => {
          const [chart, view] = [topOf(board.get("cash")?.chart), topOf(board.get("streets")?.view)]
          if (chart === null) return 0
          // In a tall window both are there at once, so it waits until the streets have been seen.
          const from = view === null ? 1.02 : clamp(chart - view, 0.8, 1.02)
          return between(-chart, -from, -max(from - 0.4, 0.52))
        },
        way: { x: 90, z: 60 },
        moving: cash.swinging,
      },
      {
        here: () => ring?.hasRenters() ?? false,
        pose: () => ring!.renters(),
        arrived: () => ring?.arrived(topOf(board.get("cash")?.chart)) ?? 0,
        way: { x: -40, y: -30, z: 220, turns: 1 },
        moving: () => ring?.moving() ?? false,
      },
    ]
    const traveller = createTraveller(stage, renter.copy(), createSplitRing(materials, 0.03), stops)
    traveller.drawOn(board.get("travel")?.canvas ?? null)

    /* ---------- what the sections change ---------- */
    let changed = true
    const redraw = () => {
      changed = true
      for (const part of [kinds, inside, streets, ring, footer]) part?.redraw()
      stage.refresh()
    }
    const sizes = new ResizeObserver(redraw)
    const follow = (name: SpotName) => {
      if (name === "travel") traveller.drawOn(board.get("travel")?.canvas ?? null)
      else if (name === "places") lock.update()
      else if (name === "house") inside.update()
      else if (name === "streets") streets?.update()
      else if (name === "landlords") ring?.update()
      else if (name === "saved") footer?.update()
      else if (name === "kinds") kinds?.redraw()
      const spot = board.get(name)
      if (spot && "canvas" in spot && name !== "travel" && name !== "landlords") sizes.observe(spot.canvas)
      stage.refresh()
    }
    board.watch(follow, signal)
    for (const name of ["places", "house", "kinds", "streets", "saved"] as const) follow(name)
    signal.addEventListener("abort", () => sizes.disconnect())
    window.addEventListener("resize", redraw, { signal })
    onLost = () => {
      hero.lose()
      // It lies over the page and would no longer move with it.
      traveller.hide()
    }
    onRestored = () => {
      hero.restore()
      redraw()
    }

    /* ---------- the pointer turns the models a little ---------- */
    const look = { to: 0, at: 0 }
    if (!still && window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      window.addEventListener(
        "pointermove",
        ({ clientX }) => {
          look.to = clientX / window.innerWidth - 0.5
          if (inside.near(0) || board.get("streets")) stage.kick()
        },
        { passive: true, signal },
      )

    /* ---------- one frame, in the order things depend on each other ---------- */
    const search = surfaces[0].querySelector<HTMLElement>(".l-fit")
    const button = surfaces[0].querySelector<HTMLElement>(".l-go")
    let mask = ""
    const slipUnder = () => {
      const canvas = board.get("travel")?.canvas
      if (!canvas) return
      const onTheWay = traveller.arrivals[CARD] > 0 && traveller.arrivals[CARD] < 1 && traveller.pose() !== null
      let next = ""
      if (onTheWay && window.innerWidth > 860 && search && button) {
        const [top, bottom] = [search.getBoundingClientRect().top + 22, button.getBoundingClientRect().bottom + 8]
        const { box } = traveller
        if (box.bottom > top - 110 && box.top < bottom + 110) next = maskUnder(top, bottom, box.top)
      }
      if (next === mask) return
      mask = next
      canvas.style.maskImage = next
    }

    let time = 0
    stage.onFrame((seconds) => {
      time += seconds
      const cutting = cutter.step(seconds, still)
      const isNew = changed || cutting
      changed = false
      if (cutting) ring?.redraw()

      let busy = traveller.follow(seconds) || cutting
      // Without motion every part has a key of its own, and none of them travels.
      const at = traveller.at()
      const travelling = !still && traveller.arrivals.some((arrived, index) => index > 0 && arrived > 0 && (stops[index].here?.() ?? true))
      busy = hero.step(seconds, travelling) || busy
      busy = cash.step(seconds) || busy

      look.at += (look.to - look.at) * closing(seconds, 5)
      if (abs(look.to - look.at) > 0.002 && (inside.near(-30) || streets)) busy = true
      busy = inside.step(seconds, time, still || at === HOUSE, look.at, isNew) || busy
      busy = streets?.step(seconds, still || at === STREETS, look.at, isNew) || busy

      busy = ring?.step(seconds) || busy
      const atRing = still ? 1 : traveller.arrivals[RING]
      ring?.meet(atRing)
      const hasOwn = (index: number | null) => index === HOUSE || index === STREETS || index === RING
      const onRing = ring !== null && ring.hasRenters() && ring.ownRenters() && traveller.arrivals[RING] > 0.001
      busy = traveller.step(hasOwn(at) || onRing || (still && at !== CARD && at !== CASH)) || busy
      slipUnder()
      lock.step(at === CARD, traveller.arrivals[CARD] > 0.5 && traveller.arrivals[HOUSE] < 0.5)

      hero.show()
      busy = kinds?.step(seconds) || busy
      ring?.draw()
      busy = footer?.step(seconds, isNew) || busy
      return busy
    })

    /* ---------- the rest is built in the background, what's closest to the reader first ---------- */
    const distance = (name: SpotName, element: Element | undefined) => {
      const box = element?.getBoundingClientRect()
      return { name, away: box ? Math.max(0, box.top - window.innerHeight, -box.bottom) : Infinity }
    }
    const order = [
      distance("kinds", board.get("kinds")?.row),
      distance("streets", board.get("streets")?.view ?? document.getElementById("campus") ?? undefined),
      distance("landlords", board.get("landlords")?.section),
      distance("saved", board.get("saved")?.canvas),
    ].toSorted((a, b) => a.away - b.away)
    const finish = async () => {
      for (const { name } of order) {
        if (name === "kinds") kinds = await createKindsRow(stage, board, step)
        else if (name === "streets") streets = await step(() => createStreetsView(stage, board, renter.copy, step))
        else if (name === "landlords") ring = await step(() => createLandlordRing(stage, board, materials, { renter: renter.copy(), plain: models.plain }))
        else footer = await step(() => createFooterPeg(stage, board, materials, models))
        follow(name)
      }
      onBuilt()
    }
    finish().catch((error: unknown) => {
      if (signal.aborted) return
      console.warn("Part of the 3D scene couldn't be built, so the sections stay flat.", error)
      onBroken()
    })

    return {
      cut: (next) => {
        cutter.to(next)
        changed = true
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
