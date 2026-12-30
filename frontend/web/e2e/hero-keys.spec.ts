/// <reference lib="dom" />
import { expect, test, type Page } from "@playwright/test"
import type { DirectionalLight, Mesh, Object3D, Vector3 } from "three"
import { canDraw, NO_CARD, watchThree } from "./watch-three.ts"

/** The 3D keys in the hero, measured on the real models. */

type Spot = "ring" | "middle of the ring" | "head" | "blade" | "tip" | "brass" | "tag"
interface Edges {
  left: number
  right: number
  top: number
  bottom: number
}
interface Keys {
  /** Where a point on the keys is in the window. */
  spot: (name: Spot) => [x: number, y: number]
  /** How far the ring is from its place, in pixels, and how big one key unit is there. */
  away: () => { x: number; y: number; unit: number }
  held: () => boolean
  carried: () => boolean
  /** How far each piece has turned from where it lies. */
  turned: () => number[]
  /** The outline of the renter's key, as numbers. */
  teeth: () => number[]
  /** How many pictures have been drawn. */
  pictures: () => number
  memory: () => { geometries: number; textures: number; lost: boolean }
  loseContext: () => void
  restoreContext: () => void
  /** Compares every corner of the models with what was painted. */
  compare: () => { missing: number; shadowMissing: number; outside: number; shadowEdge: number; unlit: number; unit: number }
}
declare global {
  interface Window {
    keys: Keys
    frames3D: { pause: () => void; goOn: () => void; perSecond: (count: number) => void }
  }
}

/** Lets a test stop time for the keys, so it can reach for one that's moving, however slow the computer is, or slow the screen down. Runs before anything else. */
function pausable() {
  const request = window.requestAnimationFrame.bind(window)
  let waiting: FrameRequestCallback[] | null = null
  let [between, last] = [0, 0]
  const frame = (callback: FrameRequestCallback) => (time: number) => {
    if (waiting) return waiting.push(callback)
    if (time !== last && time - last < between) return request(frame(callback))
    last = time
    callback(time)
  }
  window.requestAnimationFrame = (callback) => request(frame(callback))
  window.frames3D = {
    pause: () => (waiting ??= []),
    goOn: () => {
      const callbacks = waiting ?? []
      waiting = null
      for (const callback of callbacks) window.requestAnimationFrame(callback)
    },
    perSecond: (count) => (between = 1000 / count),
  }
}

/** Runs in the page before anything else, after watchThree. */
function watchKeys() {
  const { scene, renderer, project } = window.three
  let lostContext: WEBGL_lose_context
  // The other keys on the page have parts of the same names.
  const named = (name: string) => (name === "key set" ? window.three.named(name) : window.three.named("key set").getObjectByName(name)!)
  const pieces = ["brass", "steel", "tag"]
  const isMesh = (part: Object3D): part is Mesh => "isMesh" in part
  const canvases = () => [...document.querySelectorAll<HTMLCanvasElement>(".l-scene")] as [HTMLCanvasElement, HTMLCanvasElement]
  const vector = () => scene().position.clone() as Vector3
  const nothing = (): Edges => ({ left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity })
  const include = (edges: Edges, x: number, y: number) => {
    edges.left = Math.min(edges.left, x)
    edges.right = Math.max(edges.right, x)
    edges.top = Math.min(edges.top, y)
    edges.bottom = Math.max(edges.bottom, y)
  }
  /** What is painted on a layer, in the window. */
  const painted = (canvas: HTMLCanvasElement, fainterThan: number) => {
    const { data, width, height } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height)
    const edges = nothing()
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > fainterThan) include(edges, x, y)
    }
    const box = canvas.getBoundingClientRect()
    const ratio = width / box.width
    return {
      left: edges.left / ratio + box.left,
      right: (edges.right + 1) / ratio + box.left,
      top: edges.top / ratio + box.top,
      bottom: (edges.bottom + 1) / ratio + box.top,
    }
  }

  window.keys = {
    spot: (name) => {
      const [piece, x, y] = (
        {
          ring: ["key set", -0.27, 0.27],
          "middle of the ring": ["key set", 0, 0.05],
          head: ["steel", 0.35, -0.5],
          blade: ["steel", 0, -1.6],
          tip: ["steel", 0, -2.4],
          brass: ["brass", 0, -1.2],
          tag: ["tag", 0, -0.9],
        } as const
      )[name]
      const object = piece === "key set" ? named(piece).children[0] : named(piece)
      return project(vector().set(x, y, 0).applyMatrix4(object.matrixWorld))
    },
    away: () => {
      const root = named("key set").parent!
      const box = document.querySelector(".l-keys")!.getBoundingClientRect()
      const unit = Math.min(box.width / 3.32, box.height / 2.52)
      const [x, y] = project(root.position)
      return {
        x: x - (box.left + (box.width - 3.32 * unit) * (innerWidth > 860 ? 0.7 : 0.5) + 0.76 * unit),
        y: y - (box.top + (box.height - 2.52 * unit) * 0.5 + 0.46 * unit),
        unit,
      }
    },
    held: () => document.documentElement.classList.contains("l-holding"),
    carried: () => canvases()[1].hasAttribute("data-carried"),
    turned: () => [0.52, 1.06, -0.16].map((rest, i) => named(pieces[i]).rotation.z - rest),
    teeth: () => {
      const numbers: number[] = []
      named("steel").traverse((part) => {
        if (isMesh(part)) numbers.push(...part.geometry.attributes.position.array)
      })
      return numbers
    },
    pictures: () => renderer().info.render.frame,
    memory: () => ({ ...renderer().info.memory, lost: renderer().getContext().isContextLost() }),
    loseContext: () => {
      lostContext = renderer().getContext().getExtension("WEBGL_lose_context")!
      lostContext.loseContext()
    },
    restoreContext: () => lostContext.restoreContext(),

    compare: () => {
      const [shadowCanvas, keysCanvas] = canvases()
      const wall = scene().children.find((part) => isMesh(part))!
      const sun = scene().children.find((part) => "isDirectionalLight" in part) as DirectionalLight
      const hero = keysCanvas.getBoundingClientRect()
      const unit = window.keys.away().unit
      const below = shadowCanvas.getBoundingClientRect().bottom
      const real = nothing()
      const shadow = nothing()
      let unlit = 0
      const corner = vector()
      const inLight = vector()
      for (const name of [...pieces, "ring"]) {
        named(name).traverse((part) => {
          if (!isMesh(part) || !part.castShadow) return
          const { position } = part.geometry.attributes
          const every = position.count > 9000 ? 3 : 1
          for (let i = 0; i < position.count; i += every) {
            corner.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld)
            include(real, ...project(corner))
            // The light has to reach every corner, or its shadow would end in a straight line.
            inLight.copy(corner).project(sun.shadow.camera)
            unlit = Math.max(unlit, Math.abs(inLight.x) - 1, Math.abs(inLight.y) - 1)
            if (name === "ring") continue
            const height = corner.z - wall.position.z
            const [x, y] = project({ x: corner.x + 0.5 * height, y: corner.y - 0.72 * height, z: wall.position.z })
            // What falls outside the page can't be seen.
            if (x >= hero.left && x <= hero.right && y >= hero.top && y <= below) include(shadow, x, y)
          }
        })
      }
      const keysPainted = painted(keysCanvas, 0)
      const shadowPainted = painted(shadowCanvas, 3)
      const short = (drawn: Edges, wanted: Edges, page: Edges, slack: number) =>
        Math.max(
          0,
          ...(["left", "top"] as const).map((side) => (wanted[side] > page[side] + slack ? drawn[side] - wanted[side] - slack : 0)),
          ...(["right", "bottom"] as const).map((side) => (wanted[side] < page[side] - slack ? wanted[side] - slack - drawn[side] : 0)),
        )
      // The last pixels of a soft shadow are too faint to count, so the shadow may look a little smaller.
      const soft = unit * 0.09
      return {
        missing: short(keysPainted, real, hero, 1.5),
        shadowMissing: short(shadowPainted, shadow, { ...hero.toJSON(), bottom: below }, soft),
        outside: Math.max(0, hero.left - real.left, real.right - hero.right, hero.top - real.top, real.bottom - hero.bottom),
        shadowEdge: soft,
        unlit,
        unit,
      }
    },
  }
}

async function watch(page: Page) {
  await page.addInitScript(watchThree)
  await page.addInitScript(watchKeys)
  await page.addInitScript(pausable)
}
/** Opens the page and waits until the keys can be picked up and the parts further down are built, which use the same light. */
async function open(page: Page) {
  await watch(page)
  await page.goto("/")
  test.skip(!(await canDraw(page)), NO_CARD)
  await ready(page)
}
async function ready(page: Page) {
  await expect(page.locator("#top")).toHaveAttribute("data-scene", "ready", { timeout: 15_000 })
  await expect(page.locator(".l-page")).toHaveAttribute("data-models", "on", { timeout: 15_000 })
}

const held = (page: Page) => page.evaluate(() => window.keys.held())
const spot = (page: Page, name: Spot) => page.evaluate((name) => window.keys.spot(name), name)
const apart = ([x, y]: [number, number], toX: number, toY: number) => Math.hypot(x - toX, y - toY)
/** Back in their place and lying still enough to be picked up again. */
const home = (page: Page) =>
  page.waitForFunction(() => {
    const { x, y } = window.keys.away()
    return !window.keys.held() && !window.keys.carried() && Math.hypot(x, y) < 1
  })
/** The keys sway a little, so the pointer goes to where they are now. */
async function pointAt(page: Page, name: Spot) {
  await page.mouse.move(...(await spot(page, name)))
  const at = await spot(page, name)
  await page.mouse.move(...at)
  return at
}
/** Time stands still in between: a test needs longer than a hand to press where it's pointing. */
async function pickUp(page: Page, name: Spot) {
  await page.evaluate(() => window.frames3D.pause())
  const at = await pointAt(page, name)
  await page.mouse.down()
  await page.evaluate(() => window.frames3D.goOn())
  return at
}
/** Picks them up and takes them somewhere over the headline. */
async function carryOff(page: Page, name: Spot = "tag") {
  await home(page)
  await pickUp(page, name)
  await page.mouse.move(500, 400, { steps: 10 })
  expect(await held(page)).toBe(true)
}

test.describe("with a mouse", () => {
  test("every piece can be picked up by what you can see of it", async ({ page }) => {
    await open(page)
    const look = () => page.evaluate(() => getComputedStyle(document.querySelector("h1")!).cursor)
    for (const name of ["ring", "head", "blade", "tip", "brass", "tag"] as const) {
      await pointAt(page, name)
      await expect.poll(look, name).toBe("grab")
      await pickUp(page, name)
      expect(await held(page), name).toBe(true)
      await expect.poll(look, name).toBe("grabbing")
      await page.mouse.up()
      expect(await held(page), name).toBe(false)
      await home(page)
    }
    // The ring is a wire: there is nothing to hold in the middle of it.
    await page.mouse.move(...(await spot(page, "middle of the ring")))
    await expect.poll(look).not.toBe("grab")
    await page.mouse.down()
    expect(await held(page)).toBe(false)
    await page.mouse.up()
  })

  test("the point you took hold of stays under the pointer, in front of the page", async ({ page }) => {
    await open(page)
    const at = await pickUp(page, "head")
    await page.waitForFunction(() => window.keys.carried())
    expect(apart(await spot(page, "head"), ...at)).toBeLessThan(6)

    await page.mouse.move(420, 330, { steps: 30 })
    await expect.poll(async () => apart(await spot(page, "head"), 420, 330)).toBeLessThan(3)
    const layers = await page.evaluate(() => {
      const height = (selector: string) => Number(getComputedStyle(document.querySelector(selector)!).zIndex) || 0
      return { keys: height(".l-scene[data-carried]"), page: Math.max(...[".l-header", ".l-hero", ".l-fit", ".l-pill"].map(height)) }
    })
    expect(layers.keys).toBeGreaterThan(layers.page)
    expect(await page.evaluate(() => getSelection()!.toString())).toBe("")

    // The other pieces swing from the ring, so they no longer lie the way they did.
    const [brass, , tag] = await page.evaluate(() => window.keys.turned())
    expect(Math.abs(brass) + Math.abs(tag)).toBeGreaterThan(0.1)
    await page.mouse.up()
  })

  test("let go, they swing home in about a second and a half, and can be caught on the way", async ({ page }) => {
    await open(page)
    /** The furthest they move from one picture to the next. */
    const longestStep = () =>
      page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const steps: number[] = []
            let last = window.keys.away()
            const next = () => {
              const now = window.keys.away()
              steps.push(Math.hypot(now.x - last.x, now.y - last.y))
              last = now
              if (steps.length < 12) requestAnimationFrame(next)
              else resolve(Math.max(...steps))
            }
            requestAnimationFrame(next)
          }),
      )
    for (const wait of [300, 700]) {
      await carryOff(page, "head")
      await page.mouse.up()
      await page.waitForTimeout(wait)
      expect(await page.evaluate(() => window.keys.carried())).toBe(true)
      await pickUp(page, "head")
      expect(await held(page)).toBe(true)
      expect(await longestStep()).toBeLessThan(30)
      await page.mouse.up()
      await home(page)
    }

    await carryOff(page)
    // Held still for a moment, so they fall and aren't thrown.
    await page.waitForTimeout(300)
    await page.mouse.up()
    const started = Date.now()
    await home(page)
    expect(Date.now() - started).toBeGreaterThan(600)
    expect(Date.now() - started).toBeLessThan(2600)
  })

  test("a slow screen shows fewer pictures, not a slower movement", async ({ page }) => {
    await open(page)
    await page.evaluate(() => window.frames3D.perSecond(12))
    await carryOff(page)
    await page.waitForTimeout(300)
    await page.mouse.up()
    const started = Date.now()
    await home(page)
    expect(Date.now() - started).toBeLessThan(2600)
  })

  test("letting go over a button never presses it, and everything beside the keys still works", async ({ page }) => {
    // Picks the keys up twice and waits for them to come home.
    test.slow()
    await open(page)
    const view = page.getByRole("button", { name: /^View \d+ matching places$/ })
    const more = page.getByRole("button", { name: "One more person" })
    const people = page.getByRole("group", { name: "How many of you" })
    const over = (await view.boundingBox())!
    /** Catches the keys while they swing past in front of the button, so the mouse goes down and comes up on it. */
    const catchOverButton = async () => {
      await carryOff(page, "head")
      await page.mouse.move(over.x + 60, over.y - 150, { steps: 12 })
      // Let go with a still hand, the blade crosses the button on its way home.
      let last: [number, number] = [0, 0]
      const moved = async () => {
        const [now, before] = [await spot(page, "blade"), last]
        last = now
        return apart(now, ...before)
      }
      await expect.poll(moved, { intervals: [200] }).toBeLessThan(2)
      await page.mouse.up()
      const crossing = await page.waitForFunction(({ x, y, width, height }) => {
        const [bladeX, bladeY] = window.keys.spot("blade")
        if (bladeX < x + 8 || bladeX > x + width - 8 || bladeY < y + 8 || bladeY > y + height - 8) return null
        window.frames3D.pause()
        return [bladeX, bladeY] as [number, number]
      }, over)
      await page.mouse.move(...(await crossing.jsonValue())!)
      await page.mouse.down()
      expect(await held(page)).toBe(true)
      await page.evaluate(() => window.frames3D.goOn())
    }
    const nothingPressed = async () => {
      await page.waitForTimeout(300)
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    }
    await catchOverButton()
    await page.mouse.up()
    await nothingPressed()
    await more.click()
    await expect(people).toContainText("2")

    // Let go by the keyboard while the mouse is still down: that press is over as well.
    await catchOverButton()
    await page.keyboard.press("Escape")
    expect(await held(page)).toBe(false)
    await page.waitForTimeout(150)
    await page.mouse.up()
    await nothingPressed()
    await more.click()
    await expect(people).toContainText("3")

    // On their way home they still pass in front of the search, and would take the press.
    await home(page)
    const rent = page.getByRole("slider", { name: "Rent each, a month" })
    const before = await rent.inputValue()
    const track = (await rent.boundingBox())!
    await page.mouse.move(track.x + track.width * 0.13, track.y + track.height / 2)
    await page.mouse.down()
    await page.mouse.move(track.x + track.width * 0.5, track.y + track.height / 2, { steps: 6 })
    await page.mouse.up()
    expect(await rent.inputValue()).not.toBe(before)

    await view.click()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300)
  })

  test("a list that is open on top comes first", async ({ page }) => {
    await open(page)
    await page.getByRole("combobox", { name: /^Close to/ }).click()
    const list = page.getByRole("listbox")
    await expect(list).toBeVisible()
    const at = await spot(page, "tip")
    await page.mouse.move(...at)
    await page.mouse.down()
    expect(await held(page)).toBe(false)
    await page.mouse.up()
    await expect(list).toBeHidden()
    await pickUp(page, "tip")
    expect(await held(page)).toBe(true)
    await page.mouse.up()
  })

  test("Escape, a cancelled pointer, another window or tab all let go", async ({ page }) => {
    await open(page)
    const interruptions: [string, () => Promise<unknown>][] = [
      ["Escape", () => page.keyboard.press("Escape")],
      ["cancelled", () => page.evaluate(() => dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1 })))],
      ["another window", () => page.evaluate(() => dispatchEvent(new Event("blur")))],
      [
        "another tab",
        () =>
          page.evaluate(() => {
            Object.defineProperty(document, "hidden", { value: true, configurable: true })
            document.dispatchEvent(new Event("visibilitychange"))
          }),
      ],
    ]
    for (const [name, interrupt] of interruptions) {
      await carryOff(page)
      await interrupt()
      expect(await held(page), name).toBe(false)
      await page.mouse.up()
    }
    // Nothing is drawn while the tab is hidden, and the keys go on when it's back.
    const drawn = await page.evaluate(() => window.keys.pictures())
    await page.waitForTimeout(200)
    expect(await page.evaluate(() => window.keys.pictures())).toBe(drawn)
    await page.evaluate(() => {
      Reflect.deleteProperty(document, "hidden")
      document.dispatchEvent(new Event("visibilitychange"))
    })
    await home(page)
  })

  test("they stay inside when the pointer leaves the window or the window shrinks", async ({ page }) => {
    await open(page)
    await carryOff(page)
    await page.mouse.move(-300, -200, { steps: 6 })
    await page.waitForTimeout(300)
    expect(await held(page)).toBe(true)
    expect((await page.evaluate(() => window.keys.compare())).outside).toBe(0)

    await page.mouse.move(600, 420, { steps: 6 })
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.mouse.move(1020, 760, { steps: 8 })
    await page.waitForTimeout(300)
    expect(await held(page)).toBe(true)
    const inside = await page.evaluate(() => window.keys.compare())
    expect(inside.outside).toBe(0)
    expect(inside.missing).toBeLessThan(2)
    await page.mouse.up()
    await home(page)
  })

  test("they can only be held at the top of the page", async ({ page }) => {
    await open(page)
    await carryOff(page)
    await page.mouse.wheel(0, 300)
    await expect.poll(() => held(page)).toBe(false)
    await page.mouse.up()
    // A click after that is a click again.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
    await home(page)
    await page.getByRole("button", { name: "One more person" }).click()
    await expect(page.getByRole("group", { name: "How many of you" })).toContainText("2")

    await page.evaluate(() => window.scrollTo({ top: 200, behavior: "instant" }))
    await page.waitForTimeout(200)
    await pickUp(page, "blade")
    expect(await held(page)).toBe(false)
    await page.mouse.up()
  })
})

test.describe("with a finger", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test("a swipe scrolls, and holding or pulling sideways picks them up", async ({ page }) => {
    await open(page)
    const devtools = await page.context().newCDPSession(page)
    const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", x = 0, y = 0) =>
      devtools.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchStart" || type === "touchMove" ? [{ x, y }] : [] })
    const scrolled = () => page.evaluate(() => window.scrollY)

    let [x, y] = await spot(page, "head")
    await touch("touchStart", x, y)
    for (let i = 1; i <= 8; i++) {
      await touch("touchMove", x, y - i * 26)
      await page.waitForTimeout(12)
    }
    expect(await held(page)).toBe(false)
    await touch("touchEnd")
    await expect.poll(scrolled).toBeGreaterThan(60)

    // The page coasts on for a moment after a swipe.
    await expect(async () => {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
      await page.waitForTimeout(250)
      expect(await scrolled()).toBe(0)
    }).toPass()
    await home(page)
    ;[x, y] = await spot(page, "head")
    await touch("touchStart", x, y)
    await expect.poll(() => held(page)).toBe(true)
    for (let i = 1; i <= 14; i++) {
      await touch("touchMove", x - i * 9, y - i * 24)
      await page.waitForTimeout(16)
    }
    await expect.poll(async () => (await page.evaluate(() => window.keys.away())).y).toBeLessThan(-150)
    expect(await scrolled()).toBe(0)
    await touch("touchEnd")
    await home(page)

    ;[x, y] = await spot(page, "tag")
    await touch("touchStart", x, y)
    for (let i = 1; i <= 4; i++) await touch("touchMove", x + i * 8, y)
    await expect.poll(() => held(page)).toBe(true)
    await touch("touchCancel")
    await expect.poll(() => held(page)).toBe(false)
    await home(page)
  })
})

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } })

  test("they follow the hand without swinging, and nothing moves by itself", async ({ page }) => {
    await open(page)
    // Let everything the page still loads settle, then count.
    await page.waitForTimeout(600)
    const drawn = await page.evaluate(() => window.keys.pictures())
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => window.keys.pictures())).toBe(drawn)

    await pickUp(page, "head")
    await page.mouse.move(500, 350, { steps: 5 })
    await expect.poll(async () => apart(await spot(page, "head"), 500, 350)).toBeLessThan(2)
    for (const turn of await page.evaluate(() => window.keys.turned())) expect(turn).toBeCloseTo(0)
    await page.mouse.up()
    await expect.poll(() => page.evaluate(() => Math.hypot(window.keys.away().x, window.keys.away().y)), { timeout: 400 }).toBeLessThan(1)
  })
})

test("the answers cut the key", async ({ page }) => {
  await open(page)
  const teeth = () => page.evaluate(() => window.keys.teeth())
  const changed = (a: number[], b: number[]) => a.filter((value, i) => Math.abs(value - b[i]) > 0.002).length
  const before = await teeth()
  await page.getByRole("slider", { name: "Rent each, a month" }).fill("9000")
  await expect.poll(async () => changed(before, await teeth())).toBeGreaterThan(50)
  // They come to rest at the new depth.
  await page.waitForTimeout(700)
  const after = await teeth()
  await page.waitForTimeout(200)
  expect(changed(after, await teeth())).toBe(0)
})

test("after twenty quiet seconds nothing is drawn, until someone moves", async ({ page }) => {
  await open(page)
  const pictures = () => page.evaluate(() => window.keys.pictures())
  await page.mouse.move(300, 850)
  const awake = await pictures()
  await expect.poll(pictures).toBeGreaterThan(awake)
  await page.waitForTimeout(20_600)
  const asleep = await pictures()
  await page.waitForTimeout(500)
  expect(await pictures()).toBe(asleep)
  await page.mouse.move(320, 840)
  await expect.poll(pictures).toBeGreaterThan(asleep)
})

test.describe("the still picture", () => {
  const picture = (page: Page) => page.locator(".l-keys img")

  test("stays where 3D can't be drawn, without an error or a wasted download", async ({ page }) => {
    const problems: string[] = []
    page.on("console", (message) => ["error", "warning"].includes(message.type()) && problems.push(message.text()))
    page.on("pageerror", (error) => problems.push(error.message))
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type.startsWith("webgl") ? null : Reflect.apply(original, this, [type, ...rest])
      } as typeof original
    })
    const asked: string[] = []
    page.on("request", (request) => asked.push(request.url()))
    await page.goto("/")
    await expect(page.locator(".l-page")).toHaveAttribute("data-3d", "false")
    await expect(page.locator(".l-kind-drawing svg").first()).toBeVisible()
    await page.waitForTimeout(500)
    expect(asked.filter((url) => /landing-scene|three/.test(url))).toEqual([])
    await expect(page.locator("#top")).toHaveAttribute("data-scene", "still")
    await expect(picture(page)).toBeVisible()
    expect(problems).toEqual([])
  })

  test("shows until the keys are ready, in exactly their place", async ({ page }) => {
    let send = () => {}
    const wait = new Promise<void>((resolve) => (send = resolve))
    await page.route(/landing-scene-[^/]*\.js$/, async (route) => {
      await wait
      await route.continue()
    })
    await watch(page)
    await page.goto("/")
    test.skip(!(await canDraw(page)), NO_CARD)
    await expect(picture(page)).toBeVisible()
    await page.waitForFunction(() => document.querySelector(".l-keys img")!.getAnimations().length === 0)
    const { x, y, width } = (await picture(page).boundingBox())!
    send()
    await expect(page.locator("#top")).toHaveAttribute("data-scene", "ready")
    await expect(picture(page)).toBeHidden()
    // The picture starts 0.72 left of the ring and 0.42 above it, and is 3.42 wide, all in key units.
    const [ringX, ringY, unit] = await page.evaluate(() => {
      const place = document.querySelector(".l-keys")!.getBoundingClientRect()
      const { unit } = window.keys.away()
      return [place.left + (place.width - 3.32 * unit) * 0.7 + 0.76 * unit, place.top + (place.height - 2.52 * unit) * 0.5 + 0.46 * unit, unit]
    })
    expect(width / 3.42).toBeCloseTo(unit, 0)
    expect(Math.abs(x + 0.72 * unit - ringX)).toBeLessThan(1)
    expect(Math.abs(y + 0.42 * unit - ringY)).toBeLessThan(1)
  })

  test("comes back when the browser takes the graphics card away, and the keys return with it", async ({ page }) => {
    await open(page)
    await carryOff(page)
    await page.evaluate(() => window.keys.loseContext())
    await expect(page.locator("#top")).toHaveAttribute("data-scene", "still")
    await expect(picture(page)).toBeVisible()
    expect(await held(page)).toBe(false)
    await page.mouse.up()
    // A picture can't be picked up.
    await pickUp(page, "tag")
    expect(await held(page)).toBe(false)
    await page.mouse.up()

    await page.evaluate(() => window.keys.restoreContext())
    await expect(page.locator("#top")).toHaveAttribute("data-scene", "ready")
    await home(page)
    const back = await page.evaluate(() => window.keys.compare())
    expect(back.missing).toBeLessThan(2)
    expect(back.shadowMissing).toBeLessThan(6)
  })
})

test("leaving the page frees everything, and coming back starts again", async ({ page }) => {
  await open(page)
  await page.getByRole("link", { name: "Sign in" }).first().click()
  await page.waitForURL(/login/)
  // The address changes a moment before the page does.
  await expect(page.locator(".l-page")).toHaveCount(0)
  expect(await page.evaluate(() => window.keys.memory())).toEqual({ geometries: 0, textures: 0, lost: true })
  await page.goBack()
  await ready(page)
  await carryOff(page)
  await page.mouse.up()
})

test("the keys are only decoration for a screen reader and the keyboard", async ({ page }) => {
  await open(page)
  await expect(page.locator(".l-scene[aria-hidden='true']")).toHaveCount(2)
  await expect(page.locator(".l-scene[tabindex]")).toHaveCount(0)
})

test.describe("nothing is ever cut off", () => {
  for (const name of ["hero-keys-still", "hero-keys-still-phone"])
    test(`in the picture ${name}`, async ({ page }) => {
      await page.goto("/help")
      const edges = await page.evaluate(async (src) => {
        const image = Object.assign(new Image(), { src })
        await image.decode()
        const { width, height } = Object.assign(image, { width: image.naturalWidth, height: image.naturalHeight })
        const context = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d")!
        context.drawImage(image, 0, 0)
        const { data } = context.getImageData(0, 0, width, height)
        const strongest = (length: number, at: (i: number) => [x: number, y: number]) =>
          Math.max(...Array.from({ length }, (_, i) => at(i)).map(([x, y]) => data[(y * width + x) * 4 + 3]))
        const columns = Array.from({ length: width }, (_, x) => strongest(height, (y) => [x, y]))
        const rows = Array.from({ length: height }, (_, y) => strongest(width, (x) => [x, y]))
        // From each side: the first line with anything in it, and how much there is.
        const first = (lines: number[]) => lines.find((alpha) => alpha > 0)
        return { left: first(columns), right: first(columns.toReversed()), top: first(rows), bottom: first(rows.toReversed()), empty: [columns[0], columns.at(-1), rows[0], rows.at(-1)] }
      }, `/landing/${name}.webp`)
      expect(edges.empty).toEqual([0, 0, 0, 0])
      // The shadow lies on the right and at the bottom. It's soft, so its last line is faint. Cut off, it would be as dark as the rest.
      expect(edges.right).toBeLessThan(8)
      expect(edges.bottom).toBeLessThan(8)
    })

  const SIZES = [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1080],
    [2560, 1440],
  ] as const
  /** Corners, the headline, the text and the search, as shares of the window. */
  const ROUTE = [
    [0.01, 0.02],
    [0.99, 0.02],
    [0.99, 0.98],
    [0.01, 0.98],
    [0.3, 0.2],
    [0.04, 0.25],
    [0.5, 0.45],
    [0.2, 0.65],
    [0.6, 0.88],
    [0.92, 0.86],
  ] as const

  for (const [width, height] of SIZES) {
    test(`${width} × ${height}`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.setViewportSize({ width, height })
      await open(page)
      const check = async (where: string) => {
        const seen = await page.evaluate(() => window.keys.compare())
        const message = `${where}: ${JSON.stringify(seen)}`
        expect(seen.missing, message).toBeLessThan(2)
        expect(seen.shadowMissing, message).toBeLessThan(14)
        expect(seen.unlit, message).toBeLessThanOrEqual(0)
        expect(seen.outside, message).toBeLessThan(8)
      }
      await check("at rest")
      for (const name of ["ring", "tip"] as const) {
        await home(page)
        await pickUp(page, name)
        expect(await held(page)).toBe(true)
        for (const [x, y] of ROUTE) {
          await page.mouse.move(x * width, y * height, { steps: 14 })
          await check(`${name} at ${x}, ${y}`)
        }
        // Thrown about, and let go at speed.
        for (const [x, y] of [
          [0.9, 0.2],
          [0.1, 0.7],
          [0.9, 0.8],
        ]) {
          await page.mouse.move(x * width, y * height, { steps: 4 })
          await check(`${name} thrown to ${x}, ${y}`)
        }
        await page.mouse.up()
        for (let i = 0; i < 4; i++) {
          await page.waitForTimeout(180)
          await check(`${name} on the way back`)
        }
      }
    })
  }
})
