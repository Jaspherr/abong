/// <reference lib="dom" />
import { expect, test, type Locator, type Page } from "@playwright/test"
import type { Mesh, MeshStandardMaterial, Object3D } from "three"
import { canDraw, NO_CARD, watchThree } from "./watch-three.ts"

/**
 * Everything 3D below the hero, and the renter's key that travels between it. Whatever way someone
 * gets to a place on the page, it has to look the same there.
 */

/** What the scroll decides, measured on the real models and only for what's on the screen. */
interface Look {
  /** The renter's key lies with the others in the hero. */
  heroKey: boolean | null
  /** Where the travelling key hangs, when it shows. */
  travelling: [x: number, y: number] | null
  /** How far the renter's key on its bed is above or below its place just now, in pixels. */
  bob: number | null
  lock: boolean
  house: { turn: number; roof: number; key: boolean } | null
  streets: { tilt: number; turn: number; key: boolean; words: number[] } | null
  ring: { x: number; y: number; keys: number; renters: boolean } | null
  peg: boolean | null
}
interface Story {
  look: () => Look
  /** The renter's rent tag and keys on the landlord's ring. */
  ring: () => { keys: number; loose: number; tagFacing: number }
  /** Where to take hold of the last key on the ring, and the size of a key unit. */
  grip: () => { x: number; y: number; unit: number; hookX: number; hookY: number }
  pictures: () => number
  /** Every canvas whose picture runs into its own edge inside the window, where it would look cut off. */
  cutOff: () => string[]
}
declare global {
  interface Window {
    story: Story
  }
}

function watchStory() {
  const { named, project, renderer } = window.three
  const onScreen = (element: Element | null, room = 0) => {
    if (!element) return false
    const { top, bottom } = element.getBoundingClientRect()
    return bottom > room && top < innerHeight - room
  }
  const place = (object: Object3D) => project(object.getWorldPosition(object.position.clone()))
  const bob = () => {
    if (!onScreen(document.querySelector(".l-cut-open .l-model"), 40)) return null
    const { parent, position } = named("renter's key on its bed")
    const y = (at: typeof position) => project(parent!.localToWorld(at))[1]
    return y(position.clone()) - y(position.clone().setY(0))
  }
  const landlords = () => named("landlord keys")
  const inRing = () => {
    const pieces: Object3D[] = []
    landlords().traverse((part) => {
      if (["tag", "renter", "key"].includes(part.name)) pieces.push(part)
    })
    return pieces
  }

  window.story = {
    look: () => {
      const travelling = document.querySelector<HTMLElement>(".l-travelling-key")!
      const words = [...document.querySelectorAll<HTMLElement>(".l-campus-model :is(.l-flag, .l-school-name)")]
      const air = document.querySelector<HTMLElement>(".l-air canvas")
      return {
        heroKey: onScreen(document.querySelector(".l-keys")) ? named("steel").visible : null,
        travelling: travelling.style.visibility === "visible" ? project(named("travelling key").position) : null,
        bob: bob(),
        lock: document.querySelector(".l-lock")!.hasAttribute("data-shown"),
        house: onScreen(document.querySelector(".l-cut-open .l-model"), 40)
          ? { turn: named("inside").rotation.y, roof: named("roof").position.y, key: named("renter's key on its bed").visible }
          : null,
        streets: onScreen(document.querySelector(".l-campus-model"), 80)
          ? {
              tilt: named("campus").rotation.x,
              turn: named("campus").rotation.y,
              key: named("renter's key on the streets").visible,
              words: words.flatMap((word) => {
                const { left, top } = word.getBoundingClientRect()
                return [left, top, Number(getComputedStyle(word).opacity) * 100]
              }),
            }
          : null,
        ring: air && air.style.visibility === "visible" && onScreen(document.querySelector("#own"), 40)
          ? {
              x: place(landlords().getObjectByName("ring")!)[0],
              y: place(landlords().getObjectByName("ring")!)[1],
              keys: inRing().filter(({ name, visible }) => name !== "tag" && visible).length,
              renters: inRing().some(({ name, visible }) => name === "renter" && visible),
            }
          : null,
        peg: onScreen(document.querySelector(".l-last-peg"), 100) ? document.querySelector(".l-last-peg")!.hasAttribute("data-live") : null,
      }
    },
    ring: () => {
      const pieces = inRing()
      const keys = pieces.filter(({ name }) => name !== "tag")
      const tag = pieces.find(({ name }) => name === "tag")!
      // A key in the hand or falling isn't near the ring any more.
      const hanging = keys.filter(({ position }) => Math.hypot(position.x, position.y + 0.6) < 0.6)
      return { keys: hanging.length, loose: keys.length - hanging.length, tagFacing: Math.cos(tag.rotation.y) }
    },
    grip: () => {
      const root = landlords()
      const key = inRing().findLast(({ name }) => name === "key") ?? inRing().findLast(({ name }) => name === "renter")!
      key.updateWorldMatrix(true, false)
      const [x, y] = project(key.localToWorld(key.position.clone().set(0, -1.45, 0)))
      const [hookX, hookY] = place(root)
      return { x, y, unit: root.scale.x, hookX, hookY }
    },
    pictures: () => renderer().info.render.frame,
    cutOff: () => {
      const names = [".l-travelling-key", ".l-kinds .l-model", ".l-cut-open .l-model", ".l-campus-model .l-model", ".l-air canvas", ".l-last-peg"]
      return names.flatMap((name) => {
        const canvas = document.querySelector<HTMLCanvasElement>(name)
        if (!canvas || !canvas.width || !onScreen(canvas, 4) || getComputedStyle(canvas).visibility === "hidden") return []
        const box = canvas.getBoundingClientRect()
        const { width, height } = canvas
        const context = canvas.getContext("2d")!
        // A browser without a window can leave room for a scrollbar it doesn't show, so the page's own edge counts.
        const [right, bottom] = [document.querySelector(".l-page")!.getBoundingClientRect().right, innerHeight]
        const ratio = width / box.width
        // Only the part of each edge that can be seen.
        const [fromX, toX] = [Math.max(0, -box.left), Math.min(box.width, right - box.left)].map((x) => Math.round(x * ratio))
        const [fromY, toY] = [Math.max(0, -box.top), Math.min(box.height, bottom - box.top)].map((y) => Math.round(y * ratio))
        if (toX - fromX < 2 || toY - fromY < 2) return []
        const edges: [side: string, seen: boolean, x: number, y: number, w: number, h: number][] = [
          ["left", box.left > 1, 0, fromY, 1, toY - fromY],
          ["right", box.right < right - 1, width - 1, fromY, 1, toY - fromY],
          ["top", box.top > 1, fromX, 0, toX - fromX, 1],
          // The ring's canvas fades out at its lower end, where keys fall through.
          ["bottom", box.bottom < bottom - 1 && name !== ".l-air canvas", fromX, height - 1, toX - fromX, 1],
        ]
        return edges.flatMap(([side, seen, x, y, w, h]) => {
          if (!seen) return []
          const { data } = context.getImageData(x, y, w, h)
          let strongest = 0
          for (let i = 3; i < data.length; i += 4) strongest = Math.max(strongest, data[i])
          // Fainter than this, the end of a soft shadow can't be seen.
          return strongest > 26 ? [`${name} on the ${side} (${strongest})`] : []
        })
      })
    },
  }
}

/** Opens the page and waits until every part is there. */
async function open(page: Page) {
  await page.addInitScript(watchThree)
  await page.goto("/")
  test.skip(!(await canDraw(page)), NO_CARD)
  await ready(page)
  await expect(page.locator("#top")).toHaveAttribute("data-scene", "ready")
}
async function ready(page: Page) {
  await expect(page.locator(".l-page")).toHaveAttribute("data-models", "on", { timeout: 20_000 })
  // The best fit's section comes with the listings, which can take longer than the models.
  await expect(page.locator("#inside .l-model")).toBeAttached()
  await page.evaluate(watchStory)
}

const jump = (page: Page, y: number) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), y)
const scrolled = (page: Page) => page.evaluate(() => window.scrollY)
/** Where to scroll to, so that this much of the window is above the element. */
const offset = (page: Page, selector: string, share = 0) =>
  page.evaluate(([selector, share]) => document.querySelector(selector)!.getBoundingClientRect().top + window.scrollY - share * innerHeight, [selector, share] as const)

/** Every value in it by its name, however deep it is. */
function flat(value: unknown, name = "", into = new Map<string, unknown>()) {
  if (typeof value === "object" && value !== null) for (const [key, inner] of Object.entries(value)) flat(inner, name ? `${name}.${key}` : key, into)
  else into.set(name, value)
  return into
}
/**
 * How far apart two values can be and still look the same. Angles count for more than pixels: a hundredth
 * of one can be seen. The travelling key swings a little where it has just arrived. Near the house that's
 * known more exactly (see below), apart from the moment it takes to follow.
 */
const room = (name: string, nearHouse: boolean) => (/turn|tilt|roof/.test(name) ? 0.01 : !name.startsWith("travelling") ? 2 : nearHouse ? 4 : 7)
const differences = ({ bob: before, ...a }: Look, { bob: after, ...b }: Look, share = 1) => {
  const [first, second] = [flat(a), flat(b)]
  // Near the house it leaves from a bed, where the keys bob up and down. It may have moved as far as they have, and no further.
  const nearHouse = before !== null && after !== null
  const bobbed = nearHouse ? after - before : 0
  const [up, down] = [Math.min(0, bobbed), Math.max(0, bobbed)]
  const apart = (name: string, by: number) => (name === "travelling.1" ? Math.max(0, up - by, by - down) : Math.abs(by))
  return [...new Set([...first.keys(), ...second.keys()])].flatMap((name) => {
    const [x, y] = [first.get(name), second.get(name)]
    const same = typeof x === "number" && typeof y === "number" ? apart(name, y - x) < room(name, nearHouse) * share : x === y
    return same ? [] : [`${name}: ${x} and ${y}`]
  })
}
/**
 * The look of the page once everything has caught up with the scroll. The key slows down as it arrives and
 * the ring swings slowly at the end, so it only counts when all of it has been in one place for a second.
 */
async function settled(page: Page) {
  let still = await page.evaluate(() => window.story.look())
  let since = Date.now()
  let moving = ["nothing seen for a second yet"]
  await expect
    .poll(
      async () => {
        const now = await page.evaluate(() => window.story.look())
        const changes = differences(still, now, 0.5)
        if (changes.length) {
          still = now
          since = Date.now()
          moving = changes
        }
        return Date.now() - since > 1_000 ? [] : moving
      },
      { message: "still moving", timeout: 8_000, intervals: [100] },
    )
    .toEqual([])
  return still
}

async function wheelTo(page: Page, y: number) {
  await page.mouse.move(20, 300)
  for (let i = 0; i < 80; i++) {
    const left = y - (await scrolled(page))
    if (Math.abs(left) < 1) return
    await page.mouse.wheel(0, Math.sign(left) * Math.min(260, Math.abs(left)))
    await page.waitForTimeout(24)
  }
}
/** The wheel lets the page glide on a little, so this stops it exactly there. */
async function glideTo(page: Page, y: number) {
  await wheelTo(page, y)
  await page.waitForTimeout(250)
  await jump(page, y)
}

/** Where the house has been put up this far. It takes a share of its section, which is shorter on phones. */
const house = async (page: Page, share: number) =>
  (await offset(page, "#inside")) + share * (await page.evaluate(() => (document.querySelector("#inside")!.getBoundingClientRect().height - innerHeight) * 0.8))

/** Places to look, from the top of the page to its end. */
async function stops(page: Page): Promise<Record<string, number>> {
  return {
    "leaving the hero": 330,
    "the best fit": await offset(page, "#find"),
    "the house half built": await house(page, 0.2),
    "the house finished": await house(page, 1),
    "on the way to the streets": await offset(page, "#campus", 0.35),
    "the streets": await offset(page, ".l-campus", 0.08),
    "the cash line": await offset(page, ".l-cost", 0.2),
    "the ring on its way": await offset(page, "#own", 0.62),
    "the landlords": await offset(page, "#own"),
    "the end": await page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
  }
}

test.describe("wherever you are on the page, it looks the same however you got there", () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`${width} × ${height}`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height })
      await open(page)
      const places = await stops(page)
      const expected: Record<string, Look> = {}

      // Slowly down, with the wheel.
      for (const [name, y] of Object.entries(places)) {
        await glideTo(page, y)
        expected[name] = await settled(page)
      }

      // What it should look like, and not only the same each time.
      const wide = width > 860
      expect(expected["the best fit"].travelling === null).toBe(!wide)
      expect(expected["the best fit"].lock).toBe(wide)
      expect(expected["the house finished"]).toMatchObject({ travelling: null, house: { key: true } })
      expect(expected["the streets"]).toMatchObject({ travelling: null, streets: { key: true } })
      expect(expected["the streets"].streets!.words.filter((_, i) => i % 3 === 2).every((opacity) => opacity === 100)).toBe(true)
      expect(expected["the cash line"].travelling).not.toBeNull()
      expect(expected["the landlords"]).toMatchObject({ travelling: null, ring: { keys: 3, renters: true } })
      expect(expected["the end"].peg).toBe(true)

      const check = async (how: string, name: string) => expect(differences(expected[name], await settled(page)), `${name}, ${how}`).toEqual([])
      // Up again, faster.
      for (const [name, y] of Object.entries(places).toReversed()) {
        for (const share of [0.4, 0.8, 1]) {
          await jump(page, (await scrolled(page)) + (y - (await scrolled(page))) * share)
          await page.waitForTimeout(16)
        }
        await check("coming up", name)
      }
      await jump(page, 0)
      expect(await settled(page)).toMatchObject({ heroKey: true, travelling: null })

      // All at once, from one end and from the other.
      for (const [name, y] of Object.entries(places)) {
        await jump(page, y > places["the streets"] ? 0 : places["the end"])
        await page.waitForTimeout(60)
        await jump(page, y)
        await check("in one jump", name)
      }

      // Opened there, with the Back button.
      for (const name of ["the house finished", "the cash line", "the landlords"]) {
        await jump(page, places[name])
        await page.waitForTimeout(300)
        await page.goto("/search")
        await page.goBack()
        await ready(page)
        await expect.poll(async () => Math.abs((await scrolled(page)) - places[name])).toBeLessThan(2)
        // The house turns a little to where the mouse is, and a new page only knows once it moves.
        await page.mouse.move(21, 300)
        await page.mouse.move(20, 300)
        await check("after coming back", name)
      }
      // The keys in the hero can still be a picture then. They're there as soon as it can be seen.
      await jump(page, 0)
      await expect(page.locator("#top")).toHaveAttribute("data-scene", "ready")
      expect(await settled(page)).toMatchObject({ heroKey: true, travelling: null })
    })
  }

  test("in a tall window the key waits at each stop until its section has been seen", async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1440 })
    await open(page)
    // The next section is in the window by now, but this one is still what's being read.
    for (const share of [0.3, 0.08]) {
      await jump(page, await offset(page, ".l-campus-model", share))
      expect(await settled(page), `the streets at ${share}`).toMatchObject({ travelling: null, streets: { key: true } })
    }
    for (const share of [0.45, 0.34]) {
      await jump(page, await offset(page, ".l-cash-line", share))
      const line = await page.evaluate(() => document.querySelector(".l-cash-line")!.getBoundingClientRect())
      const { travelling } = await settled(page)
      expect(Math.abs(travelling![0] - line.x - line.width / 2), `the cash line at ${share}`).toBeLessThan(4)
    }
    await jump(page, await offset(page, "#own"))
    expect(await settled(page)).toMatchObject({ travelling: null, ring: { keys: 3, renters: true } })
  })

  test("with the keyboard", async ({ page }) => {
    await open(page)
    await page.keyboard.press("End")
    await expect.poll(() => page.evaluate(() => Math.round(document.documentElement.scrollHeight - innerHeight - scrollY))).toBeLessThan(2)
    expect((await settled(page)).peg).toBe(true)
    await page.keyboard.press("Home")
    await expect.poll(() => scrolled(page)).toBe(0)
    expect(await settled(page)).toMatchObject({ heroKey: true, travelling: null, lock: false })
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("PageDown")
      await page.waitForTimeout(80)
    }
    await settled(page)
    const [here, now] = [await scrolled(page), await settled(page)]
    await page.keyboard.press("Home")
    await expect.poll(() => scrolled(page)).toBe(0)
    await jump(page, here)
    expect(differences(now, await settled(page))).toEqual([])
  })

  test("after the window changes size", async ({ page }) => {
    await open(page)
    await jump(page, await offset(page, "#own"))
    await settled(page)
    for (const [width, height] of [
      [820, 1000],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      await jump(page, await offset(page, "#own"))
      expect(await settled(page)).toMatchObject({ travelling: null, ring: { keys: 3, renters: true } })
    }
    await jump(page, await offset(page, ".l-campus", 0.08))
    expect(await settled(page)).toMatchObject({ travelling: null, streets: { key: true } })
  })
})

test.describe("nothing is cut off on the way down", () => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    test(`${width} × ${height}`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.setViewportSize({ width, height })
      await open(page)
      const found = new Map<string, number>()
      const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
      const step = height * 0.22
      for (let y = 0; y <= end; y += step) {
        await jump(page, y)
        await page.waitForTimeout(70)
        for (const cut of await page.evaluate(() => window.story.cutOff())) if (!found.has(cut)) found.set(cut, Math.round(y))
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      }
      expect([...found].map(([cut, y]) => `${cut} at ${y}`)).toEqual([])
    })
  }
})

test.describe("the kinds of home", () => {
  const building = (page: Page, kind: string) =>
    page.evaluate((kind) => {
      const place = window.three.named(kind)
      let ground = ""
      place.traverse((part) => {
        const { material } = part as Mesh
        if (part.name === "plot") ground = (material as MeshStandardMaterial).color.getHexString()
      })
      return { turn: place.children[0].rotation.y, ground }
    }, kind)

  test("each building stands on its own name, and answers the mouse and the keyboard", async ({ page }) => {
    await open(page)
    await jump(page, await offset(page, ".l-kinds", 0.4))
    const canvas = page.locator(".l-kinds .l-model")
    await expect(canvas).toHaveAttribute("data-live", "")
    await expect(page.locator(".l-kind-drawing svg").first()).toBeHidden()
    await page.waitForTimeout(1500)
    const [painted, buttons] = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(".l-kinds .l-model")!
      const outer = canvas.getBoundingClientRect()
      const ratio = canvas.width / outer.width
      const boxes = [...document.querySelectorAll<HTMLElement>(".l-kinds > button")].map((button) => {
        const [box, label] = [button.getBoundingClientRect(), button.querySelector(".l-kind-label")!.getBoundingClientRect()]
        const { data } = canvas
          .getContext("2d")!
          .getImageData((box.left - outer.left) * ratio, (box.top - outer.top) * ratio, box.width * ratio, (label.top - box.top) * ratio)
        let count = 0
        for (let i = 3; i < data.length; i += 4) if (data[i] > 200) count++
        return count / (data.length / 4)
      })
      return [boxes, document.querySelectorAll(".l-kinds > button").length]
    })
    expect(painted).toHaveLength(buttons)
    for (const share of painted) expect(share).toBeGreaterThan(0.12)

    const before = await building(page, "dormitory")
    await page.getByRole("button", { name: /^Dormitories/ }).hover()
    await expect.poll(async () => (await building(page, "dormitory")).turn).toBeGreaterThan(before.turn + 0.2)
    await page.mouse.move(700, 40)
    await expect.poll(async () => Math.abs((await building(page, "dormitory")).turn - before.turn)).toBeLessThan(0.02)

    await page.getByRole("button", { name: /^Boarding houses/ }).focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Enter")
    const chosen = page.locator(".l-kinds > button[aria-pressed='true']")
    const kind = (await chosen.getAttribute("data-kind"))!
    expect(kind).not.toBe("all")
    // The chosen one's ground is yellow, and "Everything" goes back to the stone of the others.
    await expect.poll(async () => (await building(page, kind)).ground).toBe("ffcf24")
    await expect.poll(async () => (await building(page, "all")).ground).toBe(before.ground)
  })
})

test.describe("inside the best fit", () => {
  test("pointing at a room, or reaching it with the keyboard, pulls it out", async ({ page }) => {
    await open(page)
    // A place with several rooms.
    await page.getByRole("button", { name: /^Boarding houses/ }).click()
    await expect(page.locator(".l-cut-open .l-rooms li").nth(1)).toBeAttached()
    await jump(page, await house(page, 1))
    await settled(page)
    const out = () => page.evaluate(() => window.three.named("house").children.filter(({ name }) => name === "room").map(({ position }) => position.z))
    const rooms = page.locator(".l-cut-open .l-rooms a")
    await rooms.nth(1).hover()
    await expect.poll(async () => (await out())[1]).toBeGreaterThan(0.6)
    expect((await out())[0]).toBeLessThan(0.1)
    await rooms.nth(0).focus()
    await expect.poll(async () => (await out())[0]).toBeGreaterThan(0.6)
    await rooms.nth(0).press("Enter")
    await expect(page).toHaveURL(/\/listing\/[^/]+#units$/)
    await expect(page.getByRole("heading", { name: "Rooms and availability" })).toBeInViewport()
  })

  test("another best fit is built in its place, with a key on each free bed", async ({ page }) => {
    await open(page)
    await jump(page, await house(page, 1))
    await settled(page)
    const name = await page.locator("#inside-title").textContent()
    const keys = () => page.evaluate(() => {
      let count = 0
      window.three.named("house").traverse((part) => {
        if (/key on (its|a) bed/.test(part.name) && part.visible) count++
      })
      return count
    })
    const free = () => page.locator(".l-cut-open [data-bed='open']").count()
    expect(await keys()).toBe(await free())
    await page.evaluate(() => document.querySelector<HTMLElement>(".l-kinds [data-kind='dormitory']")!.click())
    await expect(page.locator("#inside-title")).not.toHaveText(name!)
    await expect.poll(async () => (await keys()) - (await free())).toBe(0)
    expect(await free()).toBeGreaterThan(0)
  })
})

test.describe("the streets", () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`no flag covers another, the school or the credit: ${width} × ${height}`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.setViewportSize({ width, height })
      await open(page)
      await jump(page, await offset(page, ".l-campus", 0.02))
      for (const school of ["PHINMA UPang", "UdD", "LNU", "UCU", "PSU San Carlos"]) {
        await page.getByRole("group", { name: "Schools" }).getByRole("button", { name: new RegExp(`^${school}`) }).click()
        await expect(page.locator(".l-school-name")).toHaveText(school)
        // Bring the panel back into view: choosing a school can move the page's cards above it.
        await jump(page, await offset(page, ".l-campus-view", 0.05))
        await expect.poll(() => page.locator(".l-school-name").evaluate((word) => getComputedStyle(word).opacity), school).toBe("1")
        for (const at of [0.1, 0.9]) {
          await page.mouse.move(width * at, 4)
          await settled(page)
          const covered = await page.evaluate(() => {
            const all = [...document.querySelectorAll<HTMLElement>(".l-campus-model :is(.l-flag, .l-school-name, .l-credit)")]
            const outer = document.querySelector(".l-campus-model")!.getBoundingClientRect()
            const boxes = all.map((word) => ({ name: word.textContent!, box: word.getBoundingClientRect() }))
            return boxes.flatMap(({ name, box: a }, i) => [
              ...(a.left < outer.left || a.right > outer.right + 1 || a.top < outer.top || a.bottom > outer.bottom + 1 ? [`${name} is outside`] : []),
              ...boxes
                .slice(i + 1)
                .filter(({ box: b }) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
                .map((other) => `${name} and ${other.name}`),
            ])
          })
          expect(covered, `${school}, pointer at ${at}`).toEqual([])
        }
      }
    })
  }

  test("a flag reached with the keyboard can be seen, and opens its place", async ({ page }) => {
    await open(page)
    await jump(page, await offset(page, ".l-campus", 0.7))
    await page.getByRole("group", { name: "How to show the streets" }).getByRole("button", { name: "Map" }).focus()
    await page.keyboard.press("Tab")
    const flag = page.locator(".l-flag:focus")
    await expect(flag).toHaveCount(1)
    await expect(flag).toBeInViewport()
    await expect.poll(() => flag.evaluate((link) => getComputedStyle(link).opacity)).toBe("1")
    const name = (await flag.getAttribute("title"))!
    await page.keyboard.press("Enter")
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
  })

  test("the map takes the model's place only when asked, and the model comes back", async ({ page }) => {
    const tiles: string[] = []
    await page.route(/tile\.openstreetmap\.org/, (route) => {
      tiles.push(route.request().url())
      return route.abort()
    })
    await open(page)
    await jump(page, await offset(page, ".l-campus", 0.05))
    await settled(page)
    expect(tiles).toEqual([])
    const show = page.getByRole("group", { name: "How to show the streets" })
    await show.getByRole("button", { name: "Map" }).click()
    await expect.poll(() => tiles.length).toBeGreaterThan(0)
    await expect(page.locator(".l-campus-model")).toHaveCount(0)
    await show.getByRole("button", { name: "Model" }).click()
    await expect(page.locator(".l-campus-model .l-model")).toHaveAttribute("data-live", "")
    await expect.poll(() => page.locator(".l-school-name").evaluate((word) => getComputedStyle(word).opacity)).toBe("1")
  })
})

test.describe("the cash line", () => {
  test("the key hangs from the amount and moves the line", async ({ page }) => {
    await open(page)
    await jump(page, await offset(page, ".l-cost", 0.2))
    const [x, y] = (await settled(page)).travelling!
    const line = page.getByRole("slider", { name: "Cash each, to move in" }).last()
    const before = Number(await line.getAttribute("aria-valuenow"))
    const amount = (await page.locator(".l-cash-line > span").boundingBox())!
    expect(y).toBeGreaterThan(amount.y + amount.height)
    expect(Math.abs(x - (await page.locator(".l-cash-line").boundingBox())!.x)).toBeLessThan(2)
    // By the key itself, a little below the hole it hangs by.
    await page.mouse.move(x + 8, y + 70)
    await page.mouse.down()
    await page.mouse.move(x + 200, y + 70, { steps: 8 })
    await page.mouse.up()
    expect(Number(await line.getAttribute("aria-valuenow"))).toBeGreaterThan(before)
    const after = (await settled(page)).travelling!
    expect(Math.abs(after[0] - (await page.locator(".l-cash-line").boundingBox())!.x)).toBeLessThan(2)
  })
})

test.describe("the landlords' ring", () => {
  const ring = (page: Page) => page.evaluate(() => window.story.ring())
  const more = (page: Page) => page.getByRole("button", { name: "One more open bed" })
  const fewer = (page: Page) => page.getByRole("button", { name: "One fewer open bed" })
  const beds = async (page: Page) => Number(await page.locator(".l-own-beds output").textContent())
  /** Quicker than anyone can, and also on a button that has nothing left to do. */
  const press = async (page: Page, button: Locator, times: number) => {
    const { x, y, width, height } = (await button.boundingBox())!
    for (let i = 0; i < times; i++) await page.mouse.click(x + width / 2, y + height / 2)
  }
  const arrive = async (page: Page) => {
    await jump(page, await offset(page, "#own"))
    await settled(page)
  }

  test("is never cut off, not while it lands, with eight keys, or as they come off", async ({ page }) => {
    await open(page)
    /** Everything that's cut off in this many milliseconds. It swings, so every fourth picture is looked at. */
    const cutOff = (time: number) =>
      page.evaluate(
        (time) =>
          new Promise<string[]>((done) => {
            const seen = new Set<string>()
            const from = performance.now()
            let pictures = 0
            const look = () => {
              if (pictures++ % 4 === 0) for (const cut of window.story.cutOff()) seen.add(cut)
              if (performance.now() - from < time) requestAnimationFrame(look)
              else done([...seen])
            }
            look()
          }),
        time,
      )
    const own = await offset(page, "#own")
    for (const share of [1, 0.78, 0.56, 0.34, 0.12, 0]) {
      await jump(page, own - share * 900)
      expect(await cutOff(share ? 160 : 1500), `landing, ${share} of the window below the top`).toEqual([])
    }
    await press(page, more(page), 5)
    expect(await cutOff(1500), "eight keys").toEqual([])
    await press(page, fewer(page), 8)
    expect(await cutOff(1200), "taken off").toEqual([])
  })

  test("has a key for each open bed, however quickly that changes", async ({ page }) => {
    await open(page)
    await arrive(page)
    await expect.poll(() => ring(page)).toMatchObject({ keys: 3, loose: 0 })
    expect((await ring(page)).tagFacing).toBeGreaterThan(0.9)
    const at = await scrolled(page)

    await press(page, more(page), 9)
    expect(await beds(page)).toBe(8)
    await expect.poll(() => ring(page)).toMatchObject({ keys: 8, loose: 0 })
    await press(page, fewer(page), 9)
    expect(await beds(page)).toBe(0)
    await expect.poll(() => ring(page)).toMatchObject({ keys: 0, loose: 0 })
    // It turns over to "Full".
    await expect.poll(async () => (await ring(page)).tagFacing).toBeLessThan(-0.9)

    for (const button of [more, fewer, more, more]) await press(page, button(page), 1)
    await expect.poll(() => ring(page)).toMatchObject({ keys: 2, loose: 0 })
    await expect.poll(async () => (await ring(page)).tagFacing).toBeGreaterThan(0.9)

    await page.getByRole("slider", { name: "Your rent, per person" }).focus()
    await page.keyboard.press("Home")
    await page.keyboard.press("ArrowRight")
    await expect(page.locator(".l-own-rent output")).toHaveText(/1,600/)
    expect(await scrolled(page)).toBe(at)
  })

  test("a key pulled off fills a bed, and one put back opens it again", async ({ page }) => {
    await open(page)
    await arrive(page)
    await expect.poll(() => ring(page)).toMatchObject({ keys: 3 })
    await page.waitForTimeout(1500)
    const pull = async () => {
      const { x, y, unit } = await page.evaluate(() => window.story.grip())
      await page.mouse.move(x, y)
      await page.waitForTimeout(80)
      const now = await page.evaluate(() => window.story.grip())
      await page.mouse.move(now.x, now.y)
      await expect(page.locator("#own")).toHaveClass(/l-can-grab/)
      await page.mouse.down()
      await page.mouse.move(now.x + unit * 0.9, now.y + unit * 0.7, { steps: 14 })
    }
    await pull()
    await expect.poll(() => beds(page)).toBe(2)
    await page.mouse.up()
    await expect.poll(() => ring(page)).toMatchObject({ keys: 2, loose: 0 })

    await page.waitForTimeout(1200)
    await pull()
    await expect.poll(() => beds(page)).toBe(1)
    const { hookX, hookY, unit } = await page.evaluate(() => window.story.grip())
    await page.mouse.move(hookX + unit * 0.1, hookY + unit * 1.5, { steps: 14 })
    await page.mouse.up()
    await expect.poll(() => beds(page)).toBe(2)
    await expect.poll(() => ring(page)).toMatchObject({ keys: 2, loose: 0 })
    await expect(page.getByText("2 beds open")).toBeVisible()
  })

  test("without an open bed the renter's key stays on the cash line, and joins when one opens", async ({ page }) => {
    await open(page)
    await arrive(page)
    for (let i = 0; i < 3; i++) await fewer(page).click()
    await expect.poll(() => ring(page)).toMatchObject({ keys: 0, loose: 0 })
    await jump(page, await offset(page, ".l-cost", 0.2))
    expect((await settled(page)).travelling).not.toBeNull()
    await page.evaluate(() => document.querySelector<HTMLElement>("[aria-label='One more open bed']")!.click())
    await arrive(page)
    await expect.poll(async () => page.evaluate(() => window.story.look().ring)).toMatchObject({ keys: 1, renters: true })
    expect((await settled(page)).travelling).toBeNull()
  })
})

test("a saved place hangs a small key on the last peg", async ({ page }) => {
  await open(page)
  const pegs = () => page.evaluate(() => window.three.named("last peg").children.filter(({ name }) => name === "saved place").length)
  const before = await pegs()
  const heart = page.locator(".l-card").first().getByRole("button", { name: /^Save / })
  await heart.click()
  await expect.poll(pegs).toBe(before + 1)
  await page.locator(".l-card").first().getByRole("button", { name: /saved/i }).click()
  await expect.poll(pegs).toBe(before)
})

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } })

  test("every section shows its finished state, and nothing is drawn while nothing changes", async ({ page }) => {
    await open(page)
    const places = {
      card: await offset(page, "#find"),
      house: await offset(page, "#inside"),
      streets: await offset(page, ".l-campus", 0.05),
      cash: await offset(page, ".l-cost", 0.2),
      landlords: await offset(page, "#own"),
      end: await page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
    }
    // Nothing is taller than its content, to scroll through.
    expect(await page.evaluate(() => document.querySelector("#inside")!.getBoundingClientRect().height / innerHeight)).toBeLessThan(1.2)
    const looks: Record<string, Look> = {}
    for (const [name, y] of Object.entries(places)) {
      await jump(page, y)
      await page.waitForTimeout(400)
      looks[name] = await page.evaluate(() => window.story.look())
      const pictures = await page.evaluate(() => window.story.pictures())
      await page.waitForTimeout(400)
      expect(await page.evaluate(() => window.story.pictures()), name).toBe(pictures)
    }
    expect(looks.card.travelling).not.toBeNull()
    expect(looks.house.house).toMatchObject({ key: true })
    expect(looks.house.house!.turn).toBeCloseTo(-0.5, 2)
    expect(looks.streets.streets).toMatchObject({ key: true })
    expect(looks.cash.travelling).not.toBeNull()
    expect(looks.landlords).toMatchObject({ travelling: null, ring: { keys: 3, renters: true } })
    expect(looks.end.peg).toBe(true)

    await jump(page, places.landlords)
    await page.getByRole("button", { name: "One more open bed" }).click()
    await expect.poll(() => page.evaluate(() => window.story.ring())).toMatchObject({ keys: 4, loose: 0 })
  })
})

// The keys in the hero, in the house and at the very end keep swaying a little, and only sleep after a while.
test("where nothing sways by itself, the drawing stops soon after the scroll", async ({ page }) => {
  test.setTimeout(100_000)
  await open(page)
  const places = await stops(page)
  await page.mouse.move(20, 300)
  for (const name of ["the streets", "the cash line", "the ring on its way", "the landlords"]) {
    await jump(page, places[name])
    let drawn = -1
    // Keys swing for a few seconds before they hang still.
    await expect
      .poll(
        async () => {
          const before = drawn
          drawn = await page.evaluate(() => window.story.pictures())
          return drawn - before
        },
        { message: `${name}: pictures drawn in half a second`, timeout: 12_000, intervals: [500] },
      )
      .toBe(0)
  }
})

test("after twenty quiet seconds the house stands still, until someone moves", async ({ page }) => {
  await open(page)
  const pictures = () => page.evaluate(() => window.story.pictures())
  await jump(page, await house(page, 1))
  await page.waitForTimeout(500)
  const awake = await pictures()
  await expect.poll(pictures).toBeGreaterThan(awake)
  await page.waitForTimeout(21_000)
  const asleep = await pictures()
  await page.waitForTimeout(500)
  expect(await pictures()).toBe(asleep)
  await page.mouse.move(320, 700)
  await expect.poll(pictures).toBeGreaterThan(asleep)
})

test("when the browser takes the graphics card away, the pictures stay and come back to life", async ({ page }) => {
  await open(page)
  await jump(page, await offset(page, ".l-campus", 0.05))
  await settled(page)
  const painted = () =>
    page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(".l-campus-model .l-model")!
      return canvas.getContext("2d")!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3]
    })
  await page.evaluate(() => {
    const context = window.three.renderer().getContext()
    Object.assign(window, { card: context.getExtension("WEBGL_lose_context") })
    ;(window as unknown as { card: WEBGL_lose_context }).card.loseContext()
  })
  await expect(page.locator("#top")).toHaveAttribute("data-scene", "still")
  expect(await painted()).toBe(255)
  await expect(page.locator(".l-travelling-key")).toBeHidden()
  await jump(page, await offset(page, "#own"))
  await page.waitForTimeout(200)
  await page.evaluate(() => (window as unknown as { card: WEBGL_lose_context }).card.restoreContext())
  await expect(page.locator("#top")).toHaveAttribute("data-scene", "ready")
  expect(await settled(page)).toMatchObject({ travelling: null, ring: { keys: 3, renters: true } })
})

test("changing the answers back and forth leaves nothing behind", async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  await jump(page, await offset(page, ".l-campus", 0.05))
  const school = (name: string) => page.getByRole("group", { name: "Schools" }).getByRole("button", { name: new RegExp(`^${name}`) }).click()
  const memory = async () => {
    await jump(page, await offset(page, ".l-campus", 0.05))
    await settled(page)
    await page.waitForTimeout(1700)
    return page.evaluate(() => ({ ...window.three.renderer().info.memory }))
  }
  const round = async () => {
    for (const name of ["UdD", "PSU Lingayen", "PHINMA UPang"]) {
      await school(name)
      await expect(page.locator(".l-school-name")).toHaveText(name)
      await page.waitForTimeout(900)
    }
  }
  await round()
  const first = await memory()
  await round()
  await round()
  const last = await memory()
  expect(Math.abs(last.geometries - first.geometries)).toBeLessThan(3)
  expect(Math.abs(last.textures - first.textures)).toBeLessThan(3)
})
