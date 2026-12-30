/// <reference lib="dom" />
import { expect, test, type Page } from "@playwright/test"

/** Phase P2 of the December 2026 improvement brief: gold light always means an open slot. */

const results = (page: Page) => page.getByRole("list", { name: "Rental search results" })

/** Windows of the drawing on show that are fully lit right now. */
const litNow = (page: Page, drawing: string) =>
  page.locator(`${drawing} [data-lit-window]`).evaluateAll((panes) => panes.filter((pane) => Number(getComputedStyle(pane).opacity) > 0.99).length)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear()
      sessionStorage.setItem("e2e-init", "1")
    }
  })
})

test.describe("lit windows", () => {
  const WINDOWS = { "boarding-house": 8, dormitory: 40 } as const

  test("each property type lights one window for every open slot, and says how many", async ({ page }) => {
    await page.goto("/")
    const section = page.getByRole("region", { name: "Find the space that fits you." })
    // Counted once the page's data is in, and with the cycle paused so it can't move on halfway.
    await expect(section.getByText(/slots open across \d+ boarding houses/)).toBeAttached()
    await section.getByRole("button", { name: /^Pause/ }).click()
    for (const [type, label, sentence] of [
      ["boarding-house", "Boarding houses", /^(\d+) slots open across \d+ boarding houses, from ₱[\d,]+ per person$/],
      ["dormitory", "Dormitories", /^(\d+) slots open (?:across|in) \d+ dormitor(?:y|ies), from ₱[\d,]+ per person$/],
    ] as const) {
      await section.getByRole("button", { name: label, exact: true }).click()
      const line = section.locator(`[data-property-slide="${type}"]`).getByText(sentence)
      await expect(line).toBeVisible()
      const open = Number(sentence.exec((await line.textContent())!)![1])
      // The drawing is built first, then its windows light.
      await expect.poll(() => litNow(page, `[data-property-illustration="${type}"]`), { timeout: 12_000 }).toBe(Math.min(open, WINDOWS[type]))
    }
  })

  test("with reduced motion the windows are lit at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    const section = page.getByRole("region", { name: "Find the space that fits you." })
    await expect(section.getByText(/slots open across \d+ boarding houses/)).toBeAttached()
    expect(await litNow(page, '[data-property-illustration="boarding-house"]')).toBeGreaterThan(0)
  })

  test("the hero counts every open slot", async ({ page, isMobile }) => {
    await page.goto("/")
    const link = page.getByRole("link", { name: /^\d+ slots open today/ }).filter({ visible: true })
    await expect(link).toHaveCount(1)
    const open = Number.parseInt((await link.textContent())!.replace(/\D*(\d+).*/, "$1"))
    // More slots than windows, so all eight light and the words carry the number.
    if (!isMobile) await expect.poll(() => litNow(page, "[data-hero-house]")).toBe(8)
    await link.click()
    await expect(page).toHaveURL(/availableNow=1/)
    await expect(results(page).getByRole("article").first()).toBeVisible()
    const slots = await results(page).getByText(/^(\d+ (slots?|units?|rooms?|houses?) open|Available now)$/).allTextContents()
    expect(slots.reduce((sum, text) => sum + (Number.parseInt(text) || 1), 0)).toBe(open)
  })
})

test.describe("covers", () => {
  test("a place without a real photo shows a drawing of its type, and says so", async ({ page }) => {
    await page.goto("/search")
    await expect(results(page).getByRole("article").first()).toBeVisible()
    const cards = await results(page).getByRole("article").evaluateAll((articles) =>
      articles.map((card) => ({
        name: card.querySelector("h3")?.textContent,
        photo: card.querySelector("img")?.getAttribute("src") ?? null,
        label: ["Sample photo", "Drawing, not a photo"].filter((text) => card.textContent?.includes(text)),
        lit: card.querySelectorAll("[data-lit-window]").length,
        full: /Fully occupied|Nothing open|Available [A-Z]/.test(card.textContent ?? "") && !card.textContent?.includes("Available now"),
      })),
    )
    const drawn = cards.filter((card) => !card.photo)
    expect(drawn.length).toBeGreaterThan(0)
    for (const card of cards) {
      // Stock rooms never stand in for the real one. A stock building still can.
      if (card.photo) expect(card.photo, card.name!).toMatch(/exterior/)
      expect(card.label, card.name!).toEqual([card.photo ? "Sample photo" : "Drawing, not a photo"])
      if (!card.photo) expect(card.lit > 0, `${card.name} is lit only when something is open`).toBe(!card.full)
    }
  })
})

test.describe("empty states", () => {
  test("a page with nothing on it yet shows a house with its lights off", async ({ page }) => {
    await page.goto("/favorites")
    const saved = page.locator("main").getByRole("button", { name: /^Remove .+ from saved/ })
    await expect(saved.first()).toBeVisible()
    for (let left = await saved.count(); left > 0; left--) {
      await saved.first().click()
      await expect(saved).toHaveCount(left - 1)
    }
    await expect(page.getByText("A little room for possibility.")).toBeVisible()
    await expect(page.locator('main [data-line-house="unlit"]')).toBeVisible()
    await expect(page.locator('main [data-line-house="lit"]')).toHaveCount(0)
  })
})

test.describe("bed diagram", () => {
  const rooms = (page: Page) => page.getByRole("region", { name: "Rooms and availability" })
  const cells = (page: Page) => rooms(page).getByRole("list", { name: "Beds in each room" }).getByRole("button")
  const rows = (page: Page) => rooms(page).getByRole("list", { name: "Rooms and rent" }).getByRole("listitem").filter({ has: page.getByRole("heading") })

  test("every room is drawn with its open beds, and says so in words", async ({ page }) => {
    await page.goto("/listing/santos-boarding-house")
    await expect(rooms(page).getByText("Diagram of beds per room, not a floor plan.")).toBeVisible()
    await expect(cells(page)).toHaveCount(await rows(page).count())
    let open = 0
    for (const cell of await cells(page).all()) {
      const gold = await cell.locator('[data-bed="open"]').count()
      const all = await cell.locator("[data-bed]").count()
      await expect(cell).toHaveAccessibleName(new RegExp(gold ? (all > 1 ? `${gold} of ${all} beds open` : "Available") : "Occupied|Full|From|Reserved|Under repair"))
      open += gold
    }
    await expect(rooms(page).getByText(`${open} of 8 slots open`)).toBeVisible()
  })

  test("a room lights its row, and a row lights its room", async ({ page }) => {
    await page.goto("/listing/santos-boarding-house")
    await expect(cells(page).first()).toBeVisible()
    await expect(rooms(page).locator('[data-active="true"]')).toHaveCount(0)
    await cells(page).nth(1).focus()
    await expect(rows(page).nth(1)).toHaveAttribute("data-active", "true")
    await expect(rows(page).nth(0)).not.toHaveAttribute("data-active", "true")
    await rows(page).nth(2).getByRole("button", { name: /^Ask/ }).focus()
    await expect(cells(page).nth(2)).toHaveAttribute("data-active", "true")
    await expect(cells(page).nth(1)).not.toHaveAttribute("data-active", "true")
  })

  test("tapping a room picks it for the costs and for a message", async ({ page, isMobile }) => {
    await page.goto("/login")
    await page.getByRole("button", { name: /renter/i }).first().click()
    await page.waitForURL((url) => !url.pathname.includes("login"))
    await page.goto("/listing/santos-boarding-house")
    const cell = cells(page).filter({ hasText: "Room 201" })
    const name = "Room 201"
    await cell.click()
    await expect(cell).toHaveAttribute("aria-pressed", "true")
    await expect(rooms(page).getByRole("status")).toContainText(name)
    await expect(page.getByRole("combobox", { name: "Room or unit" })).toContainText(name)
    const message = page.getByRole("button", { name: isMobile ? "Message" : "Message landlord", exact: true })
    const room = page.getByRole("combobox", { name: "Which room or unit?" })
    await message.click()
    await expect(room).toContainText(name)
    await page.keyboard.press("Escape")
    await cell.click()
    await expect(cell).toHaveAttribute("aria-pressed", "false")
    // A room that's taken still shows its costs, but there is nothing to ask for in it.
    await cells(page).filter({ hasText: "Room 102" }).click()
    await expect(page.getByRole("combobox", { name: "Room or unit" })).toContainText("Room 102")
    await message.click()
    await expect(room).toContainText("Not sure yet")
  })

  test("rooms sit two to a row on a phone, big enough to tap", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/listing/santos-boarding-house")
    await expect(cells(page).first()).toBeVisible()
    const boxes = await Promise.all((await cells(page).all()).map((cell) => cell.boundingBox()))
    expect(new Set(boxes.map((box) => Math.round(box!.x))).size).toBe(2)
    for (const box of boxes) expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
})

test.describe("motion", () => {
  type Played = Array<{ name: string; ms: number }>
  /** Notes every named piece the browser moves in a view transition, and for how long. */
  const watchTransitions = (page: Page) =>
    page.addInitScript(() => {
      const played: Array<{ name: string; ms: number }> = []
      Object.assign(window, { __played: played })
      const start = document.startViewTransition?.bind(document)
      if (!start) return
      document.startViewTransition = ((update: () => void) => {
        const transition = start(update)
        transition.ready.then(
          () => {
            for (const { effect } of document.getAnimations()) {
              const { pseudoElement } = effect as KeyframeEffect
              if (pseudoElement?.startsWith("::view-transition-group(")) played.push({ name: pseudoElement.slice(24, -1), ms: Number(effect!.getTiming().duration) })
            }
          },
          (error) => played.push({ name: `skipped: ${error}`, ms: 0 }),
        )
        return transition
      }) as typeof document.startViewTransition
    })
  const played = (page: Page) => page.evaluate(() => (window as unknown as { __played: Played }).__played)

  test("a cover travels from its card to the listing, and back", async ({ page }) => {
    await watchTransitions(page)
    await page.goto("/search")
    await results(page).getByRole("link", { name: "Aquino Ladies' Dormitory" }).click()
    await expect(page.getByRole("heading", { level: 1, name: "Aquino Ladies' Dormitory" })).toBeVisible()
    await expect.poll(async () => (await played(page)).map((p) => p.name)).toContain("cover-aquino-ladies-dormitory")
    for (const { name, ms } of await played(page)) {
      expect(name).not.toContain("skipped")
      expect(ms, name).toBeGreaterThanOrEqual(250)
      expect(ms, name).toBeLessThanOrEqual(300)
    }
    await page.goBack()
    await expect.poll(async () => (await played(page)).filter((p) => p.name === "cover-aquino-ladies-dormitory").length).toBe(2)
  })

  test("a photo opens from its place on the page, and closes back into it", async ({ page }) => {
    await watchTransitions(page)
    await page.goto("/listing/santos-boarding-house")
    const photo = page.getByRole("button", { name: /^Open photo 1/ }).filter({ visible: true })
    await photo.click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await expect.poll(async () => (await played(page)).filter((p) => p.name === "gallery-photo").length).toBe(1)
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(photo).toBeFocused()
    await expect.poll(async () => (await played(page)).filter((p) => p.name === "gallery-photo").length).toBe(2)
    expect((await played(page)).some((p) => p.name.includes("skipped"))).toBe(false)
  })

  test("without support, or with reduced motion, pages simply change", async ({ page }) => {
    await page.addInitScript(() => Reflect.deleteProperty(Document.prototype, "startViewTransition"))
    await page.goto("/search")
    await results(page).getByRole("link", { name: "Aquino Ladies' Dormitory" }).click()
    await expect(page.getByRole("heading", { level: 1, name: "Aquino Ladies' Dormitory" })).toBeVisible()
    await page.getByRole("button", { name: /^Open photo 1/ }).filter({ visible: true }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
  })

  test("cards glide to their new places when the order changes", async ({ page }) => {
    await page.goto("/search")
    await expect(results(page).getByRole("article").first()).toBeVisible()
    // Every movement a card makes, as it's asked for.
    await page.evaluate(() => {
      const moves: number[] = []
      Object.assign(window, { __moves: moves })
      const animate = Element.prototype.animate
      Element.prototype.animate = function (keyframes, options) {
        if (this.matches("ul[aria-label='Rental search results'] > li")) moves.push(Number((options as KeyframeAnimationOptions).duration))
        return animate.call(this, keyframes, options)
      }
    })
    await page.getByRole("combobox", { name: "Sort places" }).click()
    await page.getByRole("option", { name: "Highest rent" }).click()
    const moves = () => page.evaluate(() => (window as unknown as { __moves: number[] }).__moves)
    await expect.poll(async () => (await moves()).length).toBeGreaterThan(0)
    expect(new Set(await moves())).toEqual(new Set([200]))
  })

  test("with reduced motion, cards change places at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/search")
    await expect(results(page).getByRole("article").first()).toBeVisible()
    await page.getByRole("combobox", { name: "Sort places" }).click()
    await page.getByRole("option", { name: "Highest rent" }).click()
    await expect(results(page).getByRole("article").first()).toContainText("₱22,000")
    const running = await results(page).locator("> li").evaluateAll((items) => items.flatMap((item) => item.getAnimations()).length)
    expect(running).toBe(0)
  })

  test("the filter button keeps the last count until the new one is ready", async ({ page }) => {
    await page.goto("/search")
    await expect(results(page).getByRole("article").first()).toBeVisible()
    await page.getByRole("button", { name: "Filters" }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByRole("button", { name: "Show 23 places" })).toBeVisible()
    // Every label the button has had since.
    await dialog.getByRole("button", { name: "Show 23 places" }).evaluate((button) => {
      const seen: string[] = []
      Object.assign(window, { __seen: seen })
      new MutationObserver(() => seen.push(button.textContent!)).observe(button, { subtree: true, childList: true, characterData: true })
    })
    await dialog.getByText("Bedspaces", { exact: true }).or(dialog.getByText("Bedspace", { exact: true })).first().click()
    await expect(dialog.getByRole("button", { name: /^Show \d places$/ })).toBeVisible()
    const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)
    expect(seen.filter((label) => !/^Show \d+ places?$/.test(label))).toEqual([])
  })

  test("a card and its marker light each other, with a mouse or a keyboard", async ({ page, isMobile }) => {
    test.skip(isMobile, "phones show the list or the map, not both")
    await page.goto("/search?location=san-carlos")
    const card = results(page).getByRole("article").first()
    await expect(card).toBeVisible()
    const lit = page.locator('.kasya-price-marker[data-active="true"]')
    await expect(lit).toHaveCount(0)
    await card.getByRole("link").focus()
    await expect(lit).toHaveCount(1)
    await page.getByRole("combobox", { name: "Sort places" }).focus()
    await expect(lit).toHaveCount(0)
    await page.locator(".kasya-price-marker").first().focus()
    await expect(results(page).locator('article[data-active="true"]')).toHaveCount(1)
  })
})

test.describe("home sections", () => {
  test("the campus section fills its width, and gives each school's lowest rent nearby", async ({ page, isMobile }) => {
    await page.goto("/")
    const section = page.locator("#near-schools")
    const schools = section.getByRole("list").getByRole("link")
    await expect(schools).toHaveCount(6)
    if (!isMobile) {
      const [title, list, all] = await Promise.all([section.getByRole("heading", { level: 2 }).boundingBox(), section.getByRole("list").boundingBox(), section.boundingBox()])
      expect(list!.y).toBeGreaterThan(title!.y + title!.height)
      expect(list!.width).toBeGreaterThan(all!.width * 0.9)
    }
    const first = schools.first()
    const [, rent] = /From ₱([\d,]+) per (?:person|month)/.exec((await first.textContent())!)!
    await first.click()
    await expect(page).toHaveURL(/\/near\//)
    const cards = page.locator("main").getByRole("article")
    await expect(cards.first()).toBeVisible()
    const rents = (await cards.allTextContents()).map((text) => Number(/₱([\d,]+)/.exec(text)![1].replace(",", "")))
    expect(Math.min(...rents)).toBe(Number(rent.replace(",", "")))
  })

  test("the province map sizes each town by its open slots", async ({ page }) => {
    await page.goto("/")
    const towns = page.getByRole("figure", { name: "Map of Pangasinan" }).getByRole("link")
    await expect(towns).toHaveCount(10)
    const dots = await towns.evaluateAll((links) =>
      links.map((link) => ({ label: link.getAttribute("aria-label")!, size: link.querySelector<HTMLElement>("[data-dot]")!.offsetWidth, lit: link.querySelector<HTMLElement>("[data-dot]")!.dataset.dot === "open" })),
    )
    const open = (label: string) => Number(/: (\d+) slots? open/.exec(label)?.[1] ?? 0)
    const sorted = [...dots].sort((a, b) => open(a.label) - open(b.label))
    expect(sorted.map((dot) => dot.size)).toEqual(sorted.map((dot) => dot.size).sort((a, b) => a - b))
    for (const { label, lit } of dots) expect(lit, label).toBe(open(label) > 0)
    const hero = page.getByRole("link", { name: /slots open today/ }).filter({ visible: true })
    expect(dots.reduce((sum, dot) => sum + open(dot.label), 0)).toBe(Number.parseInt((await hero.textContent())!))
  })
})

async function signInAs(page: Page, role: "renter" | "landlord" | "admin") {
  await page.goto("/login")
  await page.getByRole("button", { name: new RegExp(`Continue as ${role}`, "i") }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}

test.describe("covers with words on them", () => {
  for (const width of [360, 768, 1024, 1280, 1440, 1920]) {
    test(`the price stays clear of the drawing at ${width}px`, async ({ page, isMobile }) => {
      test.skip(isMobile, "sets its own widths")
      await page.setViewportSize({ width, height: 900 })
      for (const path of ["/listing/ferrer-compound", "/search"]) {
        await page.goto(path)
        const cards = page.getByRole("article").filter({ has: page.getByText("Drawing, not a photo", { exact: true }) }).filter({ hasText: "to move in" })
        await expect(cards.first()).toBeVisible()
        const overlaps = await cards.evaluateAll((all) =>
          all.flatMap((card) => {
            const lines = [...card.querySelectorAll("svg[viewBox='0 0 520 350'] :is(path, line, rect, circle, polyline, polygon)")].map((el) => el.getBoundingClientRect().bottom)
            const words = [...card.querySelectorAll("span")].find((el) => /^(Starting from|Rental price)$/.test(el.textContent ?? ""))
            const by = Math.max(...lines) - words!.getBoundingClientRect().top
            return lines.length && by > 1 ? [`${card.querySelector("h2, h3")?.textContent}: ${Math.round(by)}px`] : []
          }),
        )
        expect(overlaps, path).toEqual([])
      }
    })
  }

  test("a renter's own home isn't lit, because it isn't an offer", async ({ page }) => {
    await signInAs(page, "renter")
    await page.goto("/overview")
    const home = page.getByRole("region", { name: "Your home" }).getByRole("article").first()
    await expect(home.getByText("Drawing, not a photo", { exact: true })).toBeVisible()
    await expect(home.locator("[data-lit-window]")).toHaveCount(0)
  })
})

test.describe("states that move forward", () => {
  test("a viewing shows how far along it is", async ({ page }) => {
    await signInAs(page, "renter")
    await page.goto("/viewings")
    const cards = page.locator("main").getByRole("article")
    await expect(cards.first()).toBeVisible()
    const step = (card: ReturnType<typeof cards.nth>) => card.getByRole("list", { name: "Viewing progress" }).locator('[aria-current="step"]')
    for (const card of await cards.all()) {
      const badge = (await card.textContent())!.includes("Pending") ? "Requested" : "Confirmed"
      await expect(step(card)).toHaveText(badge)
    }
    // The line is drawn by scaling, so nothing around it moves.
    const line = cards.first().locator("[data-step-line]").first()
    expect(await line.evaluate((el) => getComputedStyle(el).transitionProperty)).toBe("scale")
  })

  test("a viewing that won't go ahead has no steps left to show", async ({ page }) => {
    await signInAs(page, "renter")
    await page.goto("/viewings")
    const cards = page.locator("main").getByRole("article")
    await expect(cards.first()).toBeVisible()
    await cards.first().getByRole("button", { name: /^Cancel/ }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: /^Cancel/ }).click()
    await page.getByRole("button", { name: /^Past/ }).click()
    const ended = cards.filter({ hasText: "Cancelled" })
    await expect(ended.first()).toBeVisible()
    await expect(ended.getByRole("list", { name: "Viewing progress" })).toHaveCount(0)
  })

  test("confirming availability lights a house", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties")
    await page.getByRole("button", { name: "Review and confirm all" }).click()
    await page.getByRole("dialog").getByRole("button", { name: /^Confirm all/ }).click()
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Availability confirmed" })
    await expect(toast).toBeVisible()
    await expect(toast.locator('[data-line-house="lit"]')).toBeVisible()
  })

  test("after a decision the next item slides up, but opening one doesn't move anything", async ({ page, isMobile }) => {
    test.skip(isMobile, "on a phone a decision closes the sheet")
    await signInAs(page, "admin")
    await page.goto("/admin/listings")
    const review = page.getByRole("region", { name: "Listing review" })
    await expect(review.getByRole("heading").first()).toBeVisible()
    await expect(review).not.toHaveAttribute("data-arriving", "true")
    const before = await review.getByRole("heading").first().textContent()
    await review.getByRole("button", { name: /^Approve/ }).click()
    await expect(review.getByRole("heading").first()).not.toHaveText(before!)
    await expect(review).toHaveAttribute("data-arriving", "true")
    expect(await review.evaluate((el) => getComputedStyle(el).animationDuration)).toBe("0.2s")
  })

  test("on a wide screen the landlord's queue and properties sit side by side", async ({ page, isMobile }) => {
    test.skip(isMobile)
    await signInAs(page, "landlord")
    const box = async (name: string) => (await page.getByRole("region", { name }).boundingBox())!
    await expect(page.getByRole("region", { name: "Needs you" })).toBeVisible()
    const [queue, properties, coming, messages] = await Promise.all(["Needs you", "Your properties", "Coming up", "Recent messages"].map(box))
    expect(properties.y).toBe(queue.y)
    expect(properties.x).toBeGreaterThan(queue.x + queue.width)
    // Both columns end at about the same place.
    expect(Math.abs(coming.y + coming.height - (messages.y + messages.height))).toBeLessThan(120)
  })
})
