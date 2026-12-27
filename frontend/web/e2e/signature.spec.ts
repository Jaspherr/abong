/// <reference lib="dom" />
import { expect, test, type Locator, type Page } from "@playwright/test"

/** Phase P3 of the December 2026 improvement brief: the house that builds itself, the walk home, the door and a little depth. */

const results = (page: Page) => page.getByRole("list", { name: "Rental search results" })

async function signInAs(page: Page, role: "renter" | "landlord" | "admin") {
  await page.goto("/login")
  await page.getByRole("button", { name: new RegExp(`Continue as ${role}`, "i") }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear()
      sessionStorage.setItem("e2e-init", "1")
    }
  })
})

test.describe("build the house", () => {
  const PARTS = ["ground", "walls", "windows", "door", "roof", "sign"]
  const house = (page: Page) => page.locator("[data-building-house]").filter({ visible: true })
  const built = (page: Page) => house(page).locator('[data-part][data-built="true"]').evaluateAll((parts) => parts.map((part) => (part as SVGElement).dataset.part))

  async function fillIn(page: Page) {
    await page.getByLabel("Property name").fill("Test Boarding House")
    await page.getByRole("combobox", { name: /Property type/ }).click()
    await page.getByRole("option").first().click()
    await page.getByLabel("Short headline").fill("Quiet rooms near the plaza")
    await page.getByLabel("Description").fill("A quiet boarding house near the plaza, run by the owner's family.")
    await page.getByRole("combobox", { name: /City or town/ }).click()
    await page.getByRole("option").first().click()
    await page.getByLabel("Barangay").fill("Poblacion")
    await page.getByLabel("ZIP code").fill("2400")
    await page.locator('input[type="file"]').first().setInputFiles({ name: "room.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") })
  }

  test("each finished section adds one part, from the ground up", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/new")
    await expect(house(page)).toHaveCount(1)
    const status = page.getByRole("status").filter({ hasText: /sections finished/ })
    await expect(status).toHaveText("0 of 6 sections finished")
    expect(await built(page)).toEqual([])

    // Looking at the sections that already have an answer finishes them.
    const nav = page.getByRole("navigation", { name: "Form sections" })
    for (const [index, name] of [/Who it's for/, /House rules/, /Payment terms/].entries()) {
      await nav.getByRole("link", { name }).click()
      await expect(status).toHaveText(`${index + 1} of 6 sections finished`)
      expect(await built(page)).toEqual(PARTS.slice(0, index + 1))
    }

    await fillIn(page)
    await expect(status).toHaveText("6 of 6 sections finished")
    expect(await built(page)).toEqual(PARTS)

    // Taking an answer back takes the last part down again.
    await page.getByLabel("ZIP code").fill("24")
    await expect(status).toHaveText("5 of 6 sections finished")
    expect(await built(page)).toEqual(PARTS.slice(0, 5))
  })

  test("the house stays on screen while the form scrolls", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/new")
    await page.getByLabel("ZIP code").scrollIntoViewIfNeeded()
    await expect(house(page)).toBeInViewport({ ratio: 1 })
  })

  test("with reduced motion a part is drawn at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/new")
    await page.getByRole("navigation", { name: "Form sections" }).getByRole("link", { name: /House rules/ }).click()
    const ground = house(page).locator('[data-part="ground"]')
    await expect(ground).toHaveAttribute("data-built", "true")
    expect(await ground.evaluate((part) => [getComputedStyle(part).opacity, Number.parseFloat(getComputedStyle(part).strokeDashoffset)])).toEqual(["1", 0])
  })

  test("a property that's already listed has no house to build", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/santos-boarding-house")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(page.locator("[data-building-house]")).toHaveCount(0)
  })
})

test.describe("the walk home", () => {
  const walks = (scope: Page | Locator) => scope.locator("path.abong-walk")
  const ticks = (scope: Page | Locator) => scope.locator(".abong-walk-tick")

  test("a listing shows the walk from the nearest school, marked every five minutes", async ({ page }) => {
    await page.goto("/search?near=phinma-upang")
    await expect(results(page).getByRole("article").first()).toBeVisible()
    // The farthest place that's still a walk away.
    const cards = await results(page).getByRole("article").evaluateAll((articles) =>
      articles.map((article) => ({ minutes: Number(/about (\d+) min walk/.exec(article.textContent!)?.[1] ?? 0), href: article.querySelector<HTMLAnchorElement>('a[href^="/listing/"]')!.pathname })),
    )
    const { minutes, href } = cards.sort((a, b) => b.minutes - a.minutes)[0]
    expect(minutes).toBeGreaterThan(10)

    await page.addInitScript(() => localStorage.setItem("abong:my-place", "phinma-upang"))
    await page.goto(href)
    const location = page.locator("#location")
    await location.scrollIntoViewIfNeeded()
    await expect(walks(location)).toHaveCount(1)
    const said = await location.getByText(/^Dotted line:/).textContent()
    expect(said).toContain(`about ${minutes} min on foot from PHINMA UPang`)
    expect(said).toMatch(/straight-line estimate, not a route/i)
    const marks = await ticks(location).allTextContents()
    expect(marks.length).toBeGreaterThan(0)
    expect(marks).toEqual(marks.map((_, index) => `${(index + 1) * 5} min`))
    expect(marks.length).toBeLessThanOrEqual(Math.ceil(minutes / 5) - 1)
    // They only repeat what the caption says, so nobody has to step through them.
    expect(await ticks(location).evaluateAll((els) => els.every((el) => el.getAttribute("aria-hidden") === "true" && !el.hasAttribute("tabindex")))).toBe(true)
  })

  test("choosing another campus moves the path and its dot together", async ({ page }) => {
    await page.addInitScript(() => localStorage.getItem("abong:my-place") ?? localStorage.setItem("abong:my-place", "phinma-upang"))
    await page.goto("/listing/caranglaan-house")
    const location = page.locator("#location")
    await location.scrollIntoViewIfNeeded()
    await expect(location.getByText(/^Dotted line:/)).toContainText("from PHINMA UPang")
    await location.getByRole("combobox", { name: "My campus or workplace" }).click()
    await page.getByPlaceholder(/UPang/).fill("lyceum")
    await page.getByRole("option", { name: /LNU|Lyceum/ }).first().click()
    await expect(location.getByText(/^Dotted line:/)).toContainText("from LNU")
    // Pixels from the start of the path to the dot named after the campus.
    const apart = () =>
      location.evaluate((section) => {
        const path = section.querySelector<SVGPathElement>("path.abong-walk")
        const dot = section.querySelector('.abong-place-marker[title="LNU"]')
        if (!path || !dot) return Infinity
        const start = path.getPointAtLength(0).matrixTransform(path.getScreenCTM()!)
        const box = dot.getBoundingClientRect()
        return Math.hypot(start.x - box.x, start.y - box.y)
      })
    await expect.poll(apart).toBeLessThan(3)
    // The last campus doesn't leave a dot nothing explains.
    await expect(location.locator('.abong-place-marker[title="PHINMA UPang"]')).toHaveCount(0)
  })

  for (const [why, campus] of [
    ["too far to walk", "psu-lingayen"],
    ["whose circle holds the campus", "phinma-upang"],
  ] as const) {
    test(`a listing ${why} has no path, and says nothing about one`, async ({ page }) => {
      await page.addInitScript((slug) => localStorage.setItem("abong:my-place", slug), campus)
      await page.goto("/listing/santos-boarding-house")
      const location = page.locator("#location")
      await location.scrollIntoViewIfNeeded()
      await expect(location.locator("path.abong-area")).toHaveCount(1)
      await expect(walks(location)).toHaveCount(0)
      await expect(location.getByText(/^Dotted line/)).toHaveCount(0)
    })
  }

  test("a school's page draws a path to every place within a walk", async ({ page }) => {
    await page.goto("/near/phinma-upang")
    await expect(page.locator(".abong-price-marker > span").first()).toBeVisible()
    // Zoomed out to fit every place, the marks would run into each other.
    await expect(walks(page).first()).toBeAttached()
    await expect(ticks(page)).toHaveCount(0)
    await expect(page.getByText(/^Dotted lines show the walk/)).toContainText("choose Walking distance to see the marks")
    await page.getByRole("button", { name: /^Walking distance/ }).click()
    await expect(walks(page).first()).toBeAttached()
    const near = await page.getByRole("article").filter({ hasText: /\d+ min walk/ }).count()
    expect(near).toBeGreaterThan(1)
    await expect(walks(page)).toHaveCount(near)
    await expect(ticks(page).first()).toBeAttached()
  })

  test("the note about dotted lines is there only while the map shows some", async ({ page, isMobile }) => {
    const note = page.getByText(/^Dotted lines: walks from PHINMA UPang/)
    const openMap = async () => {
      await expect(results(page).getByRole("article").first()).toBeVisible()
      if (isMobile) await page.getByRole("button", { name: "Show rental map" }).click()
      await expect(page.locator(".abong-price-marker > span").first()).toBeVisible()
    }
    await page.goto("/search?near=phinma-upang")
    await openMap()
    await expect(note).toBeVisible()
    await expect(ticks(page).first()).toBeAttached()
    // Marks never touch, however small they get.
    const nearest = await page.evaluate(() => {
      const centres = [...document.querySelectorAll<HTMLElement>(".abong-walk-tick")].map((el) => ({ walk: el.dataset.walk, size: Number.parseFloat(getComputedStyle(el, "::before").width), ...el.getBoundingClientRect().toJSON() }))
      return Math.min(...centres.flatMap((a, i) => centres.slice(i + 1).filter((b) => b.walk === a.walk).map((b) => Math.hypot(a.x - b.x, a.y - b.y) - a.size)))
    })
    expect(nearest).toBeGreaterThan(2)

    // All of Pangasinan is too far out to see a walk.
    await page.evaluate(() => localStorage.setItem("abong:my-place", "phinma-upang"))
    await page.goto("/search")
    await openMap()
    await page.waitForTimeout(800)
    await expect(walks(page)).toHaveCount(0)
    await expect(note).toHaveCount(0)
  })

  test("pointing at a result brings out its path", async ({ page, isMobile }) => {
    test.skip(isMobile, "The map and the results aren't on screen together on a phone.")
    await page.goto("/search?near=phinma-upang")
    await expect(walks(page).first()).toBeAttached()
    await expect(page.locator('path.abong-walk[data-active="true"]')).toHaveCount(0)
    await results(page).getByRole("article").filter({ hasText: /about \d\d min walk/ }).first().hover()
    await expect(page.locator('path.abong-walk[data-active="true"]')).toHaveCount(1)
  })
})

test.describe("through the door", () => {
  const door = (page: Page) => page.locator("[data-door]").filter({ visible: true })

  test("the arch opens on the first photo once a visit, and never covers the search", async ({ page, isMobile }) => {
    // Slowed down, so there's time to look at it.
    await page.addInitScript(() => {
      const add = () => document.head?.append(Object.assign(document.createElement("style"), { textContent: "[data-door] * { animation-duration: 4s !important }" }))
      if (document.head) add()
      else document.addEventListener("DOMContentLoaded", add)
    })
    await page.goto("/")
    const heading = page.getByRole("heading", { level: 1 })
    await expect(heading).toBeVisible()
    if (isMobile) await page.locator("[data-door]").filter({ visible: true }).first().scrollIntoViewIfNeeded()
    await expect(door(page)).toHaveCount(1)
    expect(await door(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none")
    const boxes = await Promise.all([door(page), heading, page.locator("form").filter({ visible: true }).first()].map((at) => at.boundingBox()))
    const [opening, ...content] = boxes
    for (const box of content) {
      const apart = opening!.x >= box!.x + box!.width || opening!.y >= box!.y + box!.height || opening!.x + opening!.width <= box!.x
      expect(apart).toBe(true)
    }
    // It goes away by itself, and doesn't come back on this visit.
    await expect(door(page)).toHaveCount(0, { timeout: 10_000 })
    await page.reload()
    await expect(heading).toBeVisible()
    await expect(page.getByText("Featured place").filter({ visible: true }).first()).toBeAttached()
    await expect(door(page)).toHaveCount(0)
  })

  test("the photo waits for nothing: a missing one opens the door too", async ({ page, isMobile }) => {
    test.skip(isMobile, "The same tile, further down the page.")
    await page.route(/\/photos\//, (route) => route.abort())
    await page.goto("/")
    await expect(page.getByText("Featured place").filter({ visible: true }).first()).toBeVisible()
    await expect(door(page)).toHaveCount(0)
  })

  test("with reduced motion there's no door at all", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    await expect(page.getByText("Featured place").first()).toBeAttached()
    await expect(page.locator("[data-door]")).toHaveCount(0)
  })
})

test.describe("the house that opens", () => {
  const section = (page: Page) => page.getByRole("region", { name: "One house, room by room." })
  const view = (page: Page) => section(page).locator("[data-view]").getAttribute("data-view")

  test("it starts as seen from the street, then opens by itself once it's on screen", async ({ page }) => {
    await page.goto("/for-landlords")
    await expect(section(page)).toBeAttached()
    expect(await view(page)).toBe("street")
    await section(page).locator("[data-view]").scrollIntoViewIfNeeded()
    await expect.poll(() => view(page)).toBe("inside")
    await expect(section(page).getByRole("button", { name: "Inside" })).toHaveAttribute("aria-pressed", "true")
  })

  test("it opens on a phone held sideways too", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto("/for-landlords")
    await section(page).locator("[data-view]").evaluate((house) => house.scrollIntoView({ block: "center" }))
    await expect.poll(() => view(page), { timeout: 4000 }).toBe("inside")
  })

  test("a choice made first is kept", async ({ page }) => {
    await page.goto("/for-landlords")
    await section(page).getByRole("button", { name: "Floor by floor" }).click()
    await page.waitForTimeout(1500)
    expect(await view(page)).toBe("floors")
  })

  test("the front comes off, then the floors lift apart, and the words match the drawing", async ({ page }) => {
    await page.goto("/for-landlords")
    const house = section(page).locator("[data-view]")
    const front = house.locator("[data-front]").first()
    await section(page).getByRole("button", { name: "From the street" }).click()
    await expect(front).toHaveCSS("opacity", "1")
    const open = await house.locator('[data-bed="open"]').count()
    // One lit window for each open bed, like everywhere else.
    expect(await house.locator("[data-lit-window]").count()).toBe(open)

    await section(page).getByRole("button", { name: "Inside" }).click()
    await expect(front).toHaveCSS("opacity", "0")
    await expect(section(page).getByText(new RegExp(`The ${open} gold beds are open`))).toBeVisible()

    const gap = () =>
      house.evaluate((svg) => {
        const box = (floor: string) => svg.querySelector(`[data-floor="${floor}"] [data-shell]`)!.getBoundingClientRect()
        return box("ground").top - box("upper").bottom
      })
    const together = await gap()
    await section(page).getByRole("button", { name: "Floor by floor" }).click()
    await expect.poll(gap).toBeGreaterThan(together + 10)
    for (const floor of ["Upper floor", "Ground floor"]) {
      const beds = house.locator(`[data-floor="${floor === "Upper floor" ? "upper" : "ground"}"] [data-bed]`)
      const free = await beds.evaluateAll((els) => els.filter((el) => (el as SVGElement).dataset.bed === "open").length)
      await expect(section(page).getByText(`${floor}: ${free} of ${await beds.count()} beds open`)).toBeVisible()
    }
    // The parts stay inside the picture.
    const [svg, roof] = await Promise.all([house.boundingBox(), house.locator("[data-roof]").boundingBox()])
    expect(roof!.y).toBeGreaterThanOrEqual(svg!.y)
  })

  test("with reduced motion it's already open", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/for-landlords")
    await expect(section(page)).toBeAttached()
    expect(await view(page)).toBe("inside")
  })
})

test.describe("a little depth", () => {
  const deep = (page: Page) =>
    page.locator("[data-hero-house] [data-depth]").evaluateAll((layers) => layers.map((layer) => Math.round((layer as SVGGElement).getBoundingClientRect().x * 10) / 10))

  test("the rooms behind the hero house's front move with the pointer, by at most 6 px", async ({ page, isMobile }) => {
    test.skip(isMobile, "There's no pointer to follow on a touch screen.")
    await page.goto("/")
    const tile = page.locator("[data-hero-house]")
    await expect(tile.getByText(/slots open today/)).toBeVisible()
    await page.mouse.move(720, 500)
    await page.waitForTimeout(500)
    const [before, tileBefore] = [await deep(page), await tile.boundingBox()]
    expect(before.length).toBeGreaterThan(1)
    const moved: number[] = []
    // Clear of the scrollbar, which takes the pointer off the page.
    for (const x of [1410, 10]) {
      await page.mouse.move(x, 500)
      await page.waitForTimeout(500)
      const after = await deep(page)
      const by = after.map((value, index) => value - before[index])
      // Every layer behind the front moves as one.
      for (const value of by) expect(value).toBeCloseTo(by[0], 0)
      moved.push(by[0])
    }
    expect(moved[0]).toBeGreaterThan(2)
    expect(moved[1]).toBeLessThan(-2)
    for (const by of moved) expect(Math.abs(by)).toBeLessThanOrEqual(6)
    expect(await tile.boundingBox()).toEqual(tileBefore)
  })

  test("with reduced motion the hero house stays still", async ({ page, isMobile }) => {
    test.skip(isMobile, "There's no pointer to follow on a touch screen.")
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    await expect(page.locator("[data-hero-house]").getByText(/slots open today/)).toBeVisible()
    const before = await deep(page)
    await page.mouse.move(1410, 500)
    await page.waitForTimeout(300)
    expect(await deep(page)).toEqual(before)
  })

  test("towns with more open slots stand higher on the map", async ({ page }) => {
    await page.goto("/")
    const figure = page.getByRole("figure", { name: "Map of Pangasinan" })
    await expect(figure.getByRole("link")).toHaveCount(10)
    await figure.scrollIntoViewIfNeeded()
    const heights = () =>
      figure.getByRole("link").evaluateAll((links) =>
        links.map((link) => {
          const [spot, top] = [link.getBoundingClientRect(), link.querySelector("[data-dot]")!.getBoundingClientRect()]
          return { open: Number(/: (\d+) slots? open/.exec(link.getAttribute("aria-label")!)?.[1] ?? 0), up: spot.y + spot.height / 2 - (top.y + top.height / 2) }
        }),
      )
    await expect.poll(async () => Math.max(...(await heights()).map((town) => town.up))).toBeGreaterThanOrEqual(8)
    await page.waitForTimeout(800)
    const towns = (await heights()).sort((a, b) => a.open - b.open)
    towns.slice(1).forEach((town, index) => expect(town.up, `${town.open} open`).toBeGreaterThanOrEqual(towns[index].up - 1))
    for (const { open, up } of towns) expect(up > 1, `${open} open`).toBe(open > 0)
    // Names stay clear of the lights.
    const covered = await figure.getByRole("link").evaluateAll((links) => {
      const lights = links.map((link) => link.querySelector("[data-dot]")!.getBoundingClientRect())
      return links
        .map((link) => [...link.querySelectorAll("span")].find((span) => span.children.length === 0 && span.textContent)!)
        .filter((name) => {
          const box = name.getBoundingClientRect()
          return box.width > 0 && lights.some((light) => light.left < box.right - 1 && box.left < light.right - 1 && light.top < box.bottom - 1 && box.top < light.bottom - 1)
        })
        .map((name) => name.textContent)
    })
    expect(covered).toEqual([])
    await expect(figure.getByText(/higher/)).toBeVisible()
  })

  test("a card's photo shifts 4 px on hover, and still fills its frame", async ({ page, isMobile }) => {
    test.skip(isMobile, "Hover doesn't apply on touch screens.")
    await page.goto("/search")
    const photo = page.locator("article img").first()
    await expect(photo).toBeVisible()
    const card = page.locator("article").first()
    const before = await card.boundingBox()
    const covers = () =>
      photo.evaluate((img) => {
        const [inner, frame] = [img.getBoundingClientRect(), img.parentElement!.getBoundingClientRect()]
        return inner.top <= frame.top && inner.bottom >= frame.bottom && inner.left <= frame.left && inner.right >= frame.right
      })
    expect(await covers()).toBe(true)
    await page.mouse.move(before!.x + before!.width / 2, before!.y + before!.height / 2)
    await expect(photo).toHaveCSS("translate", "0px -4px")
    await page.waitForTimeout(500)
    expect(await covers()).toBe(true)
    expect(await card.boundingBox()).toEqual(before)
  })

  test("with reduced motion a card's photo stays put", async ({ page, isMobile }) => {
    test.skip(isMobile, "Hover doesn't apply on touch screens.")
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/search")
    await expect(page.locator("article img").first()).toBeVisible()
    await page.locator("article").first().hover()
    await page.waitForTimeout(100)
    await expect(page.locator("article img").first()).toHaveCSS("translate", "none")
  })
})
