/// <reference lib="dom" />
import { expect, test, type Page } from "@playwright/test"

/** The landing page: the renter's four answers, and every section that follows them. */

async function signInAs(page: Page, role: "renter" | "landlord" | "admin") {
  await page.goto("/login")
  await page.getByRole("button", { name: new RegExp(`Continue as ${role}`, "i") }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}

const find = (page: Page) => page.getByRole("region", { name: /fits? you$/ })
const campus = (page: Page) => page.getByRole("region", { name: "Walk to class" })
const cost = (page: Page) => page.getByRole("region", { name: "Can you move in today?" })
const own = (page: Page) => page.getByRole("region", { name: "Landlords, see what renters see" })
const fitCount = async (page: Page) => Number.parseInt((await page.locator("#places-title").textContent())!)

const open = async (page: Page, path = "/") => {
  await page.goto(path)
  await expect(page.getByRole("heading", { level: 2, name: /^\d+ places? fits? you$/ })).toBeAttached()
}

/** Where an element's top is on the screen. */
const top = (page: Page, id: string) => page.evaluate((id) => document.getElementById(id)!.getBoundingClientRect().top, id)
const bring = (page: Page, id: string) => page.evaluate((id) => document.getElementById(id)!.scrollIntoView({ behavior: "instant" }), id)

const toEnd = (page: Page) => page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }))

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear()
      sessionStorage.setItem("e2e-init", "1")
    }
  })
})

/** How far something sticks out past the right edge. On a phone the browser zooms out to show it, and the window itself measures wider. */
const sticksOut = (page: Page) =>
  page.evaluate(
    (width) => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, window.innerWidth - width),
    page.viewportSize()!.width,
  )

// Whatever a test did, it didn't widen the page.
test.afterEach(async ({ page }, { status }) => {
  if (status === "passed" && new URL(page.url()).pathname === "/") expect(await sticksOut(page)).toBeLessThanOrEqual(0)
})

test.describe("while the page is still loading", () => {
  /** The app's own scripts wait until they're let through, as they would on a slow connection. */
  const holdScripts = async (page: Page) => {
    let letThrough = () => {}
    const held = new Promise<void>((resolve) => (letThrough = resolve))
    await page.route(/\/assets\/[^/]*\.js$/, async (route) => {
      await held
      await route.continue()
    })
    return letThrough
  }
  const early = (page: Page) => page.locator("#landing-start")
  /** Where the headline's words, the line under it and the keys are, once they've come to rest. */
  const places = (page: Page, inside: string) =>
    page.locator(inside).evaluate(async (part) => {
      // Phones have their own picture of the keys. In a window that changes size, the browser takes a moment to change it too.
      const picture = part.querySelector<HTMLImageElement>(".l-keys img")!
      while (picture.currentSrc.includes("-phone") !== matchMedia("(max-width: 860px)").matches || !picture.complete) await new Promise(requestAnimationFrame)
      await Promise.all(part.getAnimations({ subtree: true }).map(({ finished }) => finished.catch(() => null)))
      return [...part.querySelectorAll(".l-h1 > span > span, .l-lead, .l-keys img")].map((words) => {
        const { x, y, width, height } = words.getBoundingClientRect()
        return [words.textContent || "keys", ...[x, y, width, height].map(Math.round)].join(" ")
      })
    })

  test("the headline and the keys are already there, exactly where they stay", async ({ page, isMobile }) => {
    test.slow()
    const letThrough = await holdScripts(page)
    const sizes = isMobile ? [{ width: 390, height: 844 }] : [320, 768, 900, 1024, 1440, 1920].map((width) => ({ width, height: Math.min(1080, Math.round(width * 0.8)) }))
    const before: string[][] = []
    await page.goto("/", { waitUntil: "commit" })
    await expect(early(page).getByText("Find")).toBeVisible()
    await expect(page.locator(".l-header a")).toHaveCount(0)
    for (const size of sizes) {
      await page.setViewportSize(size)
      before.push(await places(page, "#landing-start"))
    }
    letThrough()
    await expect(page.getByRole("heading", { level: 1, name: "Find one that fits" })).toBeVisible()
    await expect(early(page)).toHaveCount(0)
    for (const [i, size] of sizes.entries()) {
      await page.setViewportSize(size)
      await expect.poll(() => places(page, "#top"), { message: `${size.width} wide` }).toEqual(before[i])
    }
  })

  test("it's only shown where the page opens at its top", async ({ page }) => {
    const letThrough = await holdScripts(page)
    for (const path of ["/search", "/login", "/#cost"]) {
      await page.goto(path, { waitUntil: "commit" })
      await page.waitForFunction(() => document.getElementById("root") !== null && document.styleSheets.length > 0)
      await expect(early(page)).toHaveCount(0)
    }
    letThrough()
  })

  test("a page that can't load says so, instead of staying at the headline", async ({ page }) => {
    await page.route(/\/assets\/home-page-[^/]*\.js$/, (route) => route.abort())
    await page.goto("/")
    await expect(page.getByRole("button", { name: /reload|try again/i })).toBeVisible()
    await expect(early(page)).toHaveCount(0)
  })
})

test.describe("when something is missing", () => {
  /** Changes what the demo data answers. It copies every answer it gives, and that's where this comes in. */
  const answersWith = (page: Page, change: "fail" | "all full") =>
    page.addInitScript((change) => {
      const copy = window.structuredClone
      window.structuredClone = ((value: { listings?: { slots: { total: number }; units: { capacity: number }[] }[] }) => {
        const answer = copy(value)
        if (!answer?.listings || document.documentElement.hasAttribute("data-mended")) return answer
        if (change === "fail") throw new Error("The places are out of reach")
        for (const { slots, units } of answer.listings) {
          Object.assign(slots, { open: 0, soon: 0, taken: slots.total })
          for (const unit of units) Object.assign(unit, { status: "occupied", occupiedBeds: unit.capacity, availableFrom: "2020-01-01" })
        }
        return answer
      }) as typeof structuredClone
    }, change)

  test("the search is there before the places are, and the cards have their shapes", async ({ page }) => {
    await page.addInitScript(() => {
      const random = Math.random
      // The demo's delays are random. This one is half a minute.
      Math.random = () => (new Error().stack?.includes("/services") ? 170 : random())
    })
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    const rent = page.getByRole("slider", { name: "Rent each, a month" })
    await rent.fill("4000")
    await expect(rent).toHaveValue("4000")
    await expect(page.getByRole("button", { name: "View places", exact: true })).toBeVisible()
    await expect(page.getByRole("status", { name: "Loading places" }).locator(".l-card")).toHaveCount(4)
    await expect(page.getByRole("region", { name: "Places that fit you" })).toHaveAttribute("aria-busy", "true")
  })

  test("places that don't load can be asked for again, and the answers stay", async ({ page }) => {
    await answersWith(page, "fail")
    await page.goto("/")
    const rent = page.getByRole("slider", { name: "Rent each, a month" })
    await rent.fill("4000")
    const places = page.getByRole("region", { name: "Places that fit you" })
    await expect(places.getByText("The places didn't load")).toBeAttached({ timeout: 10_000 })
    await page.evaluate(() => document.documentElement.setAttribute("data-mended", ""))
    await places.getByRole("button", { name: /try again/i }).click()
    await expect(find(page).getByRole("article").first()).toBeVisible()
    await expect(rent).toHaveValue("4000")
  })

  test("with no open place anywhere, nothing pretends to have one", async ({ page }) => {
    await answersWith(page, "all full")
    await open(page)
    await expect(find(page).getByRole("heading", { name: "Nothing fits all of that yet" })).toBeAttached()
    await expect(page.locator("#inside")).toHaveCount(0)
    await expect(cost(page).getByText("None of these places are open today.")).toBeAttached()
    await expect(cost(page).getByRole("slider")).toHaveCount(0)
  })

  for (const [name, blocked] of [["full", ["setItem"]], ["blocked", ["setItem", "getItem", "removeItem"]]] as const)
    test(`answers last for the visit when the browser's storage is ${name}`, async ({ page }) => {
      await page.addInitScript((blocked) => {
        for (const name of blocked)
          Storage.prototype[name] = () => {
            throw new DOMException("No", "QuotaExceededError")
          }
      }, blocked)
      await open(page)
      const rent = page.getByRole("slider", { name: "Rent each, a month" })
      await rent.fill("4000")
      await expect(rent).toHaveValue("4000")
      await find(page).getByRole("article").first().getByRole("link").first().click()
      await expect(page).toHaveURL(/\/listing\//)
      await page.goBack()
      await expect(rent).toHaveValue("4000")
    })
})

test.describe("the four answers", () => {
  test("pressing beside an open list only closes it", async ({ page, isMobile }) => {
    await open(page)
    await find(page).getByRole("combobox").click()
    const list = page.getByRole("listbox")
    await expect(list).toBeVisible()
    // On the first card's picture, which leads to the listing.
    const picture = (await page.locator("#find .l-card-picture").first().boundingBox())!
    const [x, y] = [picture.x + picture.width - 90, picture.y + Math.min(picture.height, page.viewportSize()!.height - picture.y) - 24]
    const press = () => (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
    await press()
    await expect(list).toHaveCount(0)
    await expect(page).toHaveURL("/")
    // The same press does open it once the list has gone.
    await press()
    await expect(page).toHaveURL(/\/listing\//)
  })

  test("each one changes the count, the heading and the best fit", async ({ page }) => {
    await open(page)
    await expect(page.getByRole("heading", { level: 1, name: "Find one that fits" })).toBeVisible()
    const before = await fitCount(page)
    expect(before).toBeGreaterThan(1)
    await expect(page.getByRole("button", { name: `View ${before} matching places` })).toBeVisible()

    await page.getByRole("slider", { name: "Rent each, a month" }).fill("2000")
    await expect.poll(() => fitCount(page)).toBeLessThan(before)
    const cheaper = await fitCount(page)
    await expect(page.getByRole("button", { name: `View ${cheaper} matching places` })).toBeVisible()
    await expect(find(page).getByText("₱2,000 a month")).toBeAttached()

    // Four people need four free beds, or a unit that sleeps four.
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "One more person" }).click()
    await expect(find(page).getByText(/^For 4 people/)).toBeAttached()
    await expect.poll(() => fitCount(page)).toBeLessThan(cheaper)

    await page.getByRole("combobox", { name: /^Close to/ }).click()
    await page.getByRole("option", { name: /^PHINMA UPang/ }).click()
    await expect(find(page).getByText(/close to PHINMA UPang/)).toBeAttached()
    await expect(page.getByRole("heading", { name: "Nothing fits all of that yet" })).toBeAttached()
    await expect(page.getByRole("button", { name: "See what comes closest" })).toBeVisible()
  })

  test("the best fit is large, and every other place says what stands in its way", async ({ page }) => {
    await open(page)
    const cards = find(page).getByRole("article")
    const count = await fitCount(page)
    await expect(cards.first()).toContainText("Your best fit")
    await expect(page.locator('.l-card[data-size="best"]')).toHaveCount(1)
    await expect(page.locator('.l-card[data-size="fits"]')).toHaveCount(count - 1)
    const rest = page.locator('.l-card[data-size="rest"]')
    await expect(page.getByRole("heading", { name: new RegExp(`^${await rest.count()} don't quite fit$`) })).toBeAttached()
    for (const card of await rest.all()) await expect(card.locator('[data-fits="false"]').first()).toBeAttached()
    for (const card of await page.locator('.l-card[data-size="fits"]').all()) await expect(card.locator('[data-fits="false"]')).toHaveCount(0)
  })

  test("a kind and an order narrow and sort the same list", async ({ page }) => {
    await open(page)
    await find(page).getByRole("button", { name: /^Dormitories/ }).click()
    await expect(find(page).getByRole("button", { name: /^Dormitories/ })).toHaveAttribute("aria-pressed", "true")
    const cards = find(page).getByRole("article")
    const fewer = await fitCount(page)
    expect(fewer).toBeGreaterThan(0)
    await find(page).getByRole("button", { name: /^Everything/ }).click()
    await expect.poll(() => fitCount(page)).toBeGreaterThan(fewer)

    await find(page).getByRole("combobox", { name: /^Sort by/ }).click()
    await page.getByRole("option", { name: "Lowest move-in cost" }).click()
    await expect(cards.first()).toContainText("Least cash to move in")
    const totals = await page.locator('.l-card:is([data-size="best"], [data-size="fits"]) .l-facts > div:first-child dd').allTextContents()
    const amounts = totals.map((text) => Number(text.replace(/\D/g, "")))
    expect(amounts.length).toBeGreaterThan(3)
    expect(amounts).toEqual([...amounts].sort((a, b) => a - b))
  })

  test("the answers are still there after a reload", async ({ page }) => {
    await open(page)
    await page.getByRole("slider", { name: "Rent each, a month" }).fill("2500")
    await page.getByRole("button", { name: "One more person" }).click()
    await page.getByRole("combobox", { name: /^Close to/ }).click()
    await page.getByRole("option", { name: /^UdD/ }).click()
    await expect(campus(page).getByRole("button", { name: /^UdD/ })).toHaveAttribute("aria-pressed", "true")
    await page.reload()
    await expect(page.getByRole("slider", { name: "Rent each, a month" })).toHaveValue("2500")
    await expect(find(page).getByText(/^For 2 people/)).toBeAttached()
    await expect(page.getByRole("combobox", { name: /^Close to/ })).toContainText("UdD")
    // The rest of the app knows the school too.
    await page.goto("/search")
    await expect(page.getByText(/UdD/).first()).toBeVisible()
  })

  test("coming back from another site returns to the same place", async ({ page }) => {
    await open(page)
    await bring(page, "own")
    await page.waitForTimeout(400)
    const before = await top(page, "own")
    // Opens the whole page again, as after another site.
    await page.goto("/search")
    await page.goBack()
    await expect(page.locator("#own")).toBeAttached()
    await expect.poll(async () => Math.abs((await top(page, "own")) - before)).toBeLessThan(3)
    await page.waitForTimeout(1500)
    expect(Math.abs((await top(page, "own")) - before)).toBeLessThan(3)
  })

  test("nothing being read moves when an answer changes", async ({ page }) => {
    await open(page)
    for (const [id, change] of [
      ["cost", () => page.locator(".l-cash-line").press("Home")],
      ["campus", () => campus(page).getByRole("button", { name: /^LNU/ }).evaluate((button) => (button as HTMLElement).click())],
    ] as const) {
      await bring(page, id)
      await page.waitForTimeout(400)
      const height = await page.evaluate(() => document.documentElement.scrollHeight)
      const before = await top(page, id)
      if (id === "cost") await page.locator(".l-cash-line").evaluate((line) => (line as HTMLElement).focus({ preventScroll: true }))
      await change()
      const seen: number[] = []
      for (let i = 0; i < 14; i++) {
        seen.push(await top(page, id))
        await page.waitForTimeout(100)
      }
      for (const at of seen) expect(Math.abs(at - before), `${id} moved`).toBeLessThanOrEqual(2)
      // The places above did change size, or this would prove nothing.
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).not.toBe(height)
    }
  })
})

test.describe("sections that follow the answers", () => {
  test("the cash line and the slider at the top are the same amount", async ({ page }) => {
    await open(page)
    const slider = page.getByRole("slider", { name: "Cash each, to move in" }).first()
    const line = cost(page).getByRole("slider", { name: "Cash each, to move in" })
    await slider.fill("4000")
    await expect(line).toHaveAttribute("aria-valuenow", "4000")
    const enough = cost(page).locator('li[data-enough="true"]')
    const before = await enough.count()

    await line.press("PageUp")
    await expect(slider).toHaveValue("9000")
    await line.press("ArrowLeft")
    await expect(slider).toHaveValue("8500")
    await expect.poll(() => enough.count()).toBeGreaterThan(before)

    // Dragged by its label.
    const amount = line.locator("span").first()
    await amount.scrollIntoViewIfNeeded()
    const tag = (await amount.boundingBox())!
    await page.mouse.move(tag.x + tag.width / 2, tag.y + tag.height / 2)
    await page.mouse.down()
    await page.mouse.move(tag.x + tag.width / 2 - 120, tag.y + tag.height / 2, { steps: 6 })
    await page.mouse.up()
    expect(Number(await slider.inputValue())).toBeLessThan(8500)
    await expect(line).toHaveAttribute("aria-valuenow", await slider.inputValue())
  })

  test("the rooms are the best fit's own", async ({ page }) => {
    await open(page)
    const name = (await find(page).getByRole("article").first().getByRole("heading").textContent())!
    const inside = page.getByRole("region", { name: `Inside ${name}` })
    await expect(inside.getByText(/^\d+ of \d+ open right now/)).toBeVisible()
    // The button. On a phone with the house model there is none, and the rooms themselves lead there.
    await inside.getByRole("link").last().click()
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
  })

  test("a school is chosen in either place, and its open places have their prices on the plan", async ({ page }) => {
    await open(page)
    await campus(page).getByRole("button", { name: /^PHINMA UPang/ }).click()
    await expect(page.getByRole("combobox", { name: /^Close to/ })).toContainText("PHINMA UPang")
    const flags = campus(page).getByRole("list", { name: "Places near PHINMA UPang" }).getByRole("link")
    await expect(flags.first()).toBeVisible()
    await expect(campus(page).getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible()
    // The model's flags rise with it, once it's reached. The places above can still be changing size.
    await expect(async () => {
      await flags.first().evaluate((flag) => flag.closest("ul")!.parentElement!.scrollIntoView({ block: "center", behavior: "instant" }))
      await expect(flags.first()).toHaveCSS("opacity", "1", { timeout: 1_500 })
    }).toPass()
    // No price covers another one.
    const covered = () =>
      flags.evaluateAll((links) => {
        const boxes = links.map((link) => link.getBoundingClientRect())
        return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length
      })
    await expect.poll(covered).toBe(0)
    const name = (await flags.first().getAttribute("title"))!
    await flags.first().click()
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
  })

  test("whichever school is picked, the page stays as wide as the screen", async ({ page }) => {
    await open(page)
    // Each has another best fit, with a row of rooms of its own.
    for (const school of await campus(page).locator(".l-schools button").all()) {
      await school.click()
      await expect(school).toHaveAttribute("aria-pressed", "true")
      await bring(page, "inside")
      await expect.poll(() => sticksOut(page), { message: (await school.locator("b").textContent())! }).toBeLessThanOrEqual(0)
    }
  })

  test("the map provider is only asked for pictures once someone opens the map", async ({ page }) => {
    const tiles: string[] = []
    await page.route(/tile\.openstreetmap\.org/, (route) => {
      tiles.push(route.request().url())
      return route.abort()
    })
    await open(page)
    await bring(page, "campus")
    await expect(campus(page).getByRole("list", { name: /^Places near/ })).toBeAttached()
    await bring(page, "own")
    await page.waitForTimeout(500)
    expect(tiles).toEqual([])
    await campus(page).getByRole("button", { name: "Map", exact: true }).click()
    await expect.poll(() => tiles.length).toBeGreaterThan(0)
    await expect(campus(page).getByRole("region", { name: /^Map around/ })).toBeAttached()
  })

  test("without streets to draw, the plan says so and offers the map", async ({ page }) => {
    await open(page)
    // Its campus is outside the area the town's street file covers.
    await campus(page).getByRole("button", { name: /^PSU Urdaneta/ }).click()
    await expect(campus(page).getByRole("heading", { name: "No street plan around PSU Urdaneta yet" })).toBeVisible()

    let broken = true
    await page.route(/\/streets\/dagupan\.json/, (route) => (broken ? route.abort() : route.continue()))
    await campus(page).getByRole("button", { name: /^UdD/ }).click()
    await expect(campus(page).getByRole("heading", { name: "The streets didn't load" })).toBeVisible()
    broken = false
    await campus(page).getByRole("button", { name: "Try again" }).click()
    await expect(campus(page).getByRole("list", { name: "Places near UdD" })).toBeAttached()
  })
})

test("every river and pond on the street plans is a closed outline, so filling one never floods the streets beside it", async ({ request, isMobile }) => {
  test.skip(isMobile, "The same files on both layouts.")
  for (const town of ["alaminos", "bayambang", "binmaley", "calasiao", "dagupan", "lingayen", "mangaldan", "san-carlos", "urdaneta", "villasis"]) {
    const response = await request.get(`/streets/${town}.json`)
    expect(response.ok(), town).toBe(true)
    const { w: water = [] } = (await response.json()) as { w?: number[][] }
    for (const outline of water) {
      const gap = Math.hypot(outline[0] - outline.at(-2)!, outline[1] - outline.at(-1)!)
      expect(gap, `${town}: its ends are ${Math.round(gap)} m apart`).toBeLessThanOrEqual(60)
    }
  }
})

test.describe("the landlords' part", () => {
  test("a rent and a number of beds show each way the room can look", async ({ page }) => {
    await open(page)
    await own(page).scrollIntoViewIfNeeded()
    const look = page.locator(".l-yours")
    const said = own(page).getByRole("status").filter({ hasText: /\S/ }).filter({ hasNot: page.locator("output") })
    const rent = own(page).getByRole("slider", { name: "Your rent, per person" })
    const card = own(page).getByRole("article")
    await expect(look).toHaveAttribute("data-shown", "large")
    await expect(card).toContainText("₱500 under their rent")

    await rent.fill("3000")
    await expect(card).toContainText("Right on their rent")
    await rent.press("ArrowRight")
    await expect(look).toHaveAttribute("data-shown", "medium")
    await expect(card).toContainText("₱100 over their rent")
    await expect(said.filter({ hasText: "A little over" })).toBeVisible()
    await rent.press("End")
    await expect(look).toHaveAttribute("data-shown", "line")
    await expect(own(page).getByText(/^Over by too much/)).toBeVisible()

    await rent.fill("2500")
    const fewer = own(page).getByRole("button", { name: "One fewer open bed" })
    await fewer.focus()
    for (let i = 0; i < 4; i++) await page.keyboard.press("Enter")
    await expect(look).toHaveAttribute("data-shown", "line")
    await expect(card).toContainText("Full right now")
    await expect(fewer).toHaveAttribute("aria-disabled", "true")
    await expect(fewer).toBeFocused()
    await own(page).getByRole("button", { name: "One more open bed" }).click()
    await expect(look).toHaveAttribute("data-shown", "large")
    await expect(card).toContainText("1 bed open")
    await expect(card).toContainText("Sample photo")
    await expect(card).toContainText("An example in Dagupan City")
  })

  test("it compares with the renter's own rent, and leads to the right form", async ({ page }) => {
    await open(page)
    await page.getByRole("slider", { name: "Rent each, a month" }).fill("5000")
    await expect(own(page).getByRole("article")).toContainText("₱2,500 under their rent")
    await expect(own(page).getByRole("link", { name: "List your place" })).toHaveAttribute("href", "/register?role=landlord")
    await signInAs(page, "landlord")
    await open(page)
    await expect(own(page).getByRole("link", { name: "List your place" })).toHaveAttribute("href", "/landlord/properties/new")
  })

  test("using a control finishes the opening, wherever the scroll is", async ({ page }) => {
    await open(page)
    // Only just in view: most of the section is still closed.
    await page.evaluate(() => window.scrollTo({ top: document.getElementById("own")!.getBoundingClientRect().top + scrollY - innerHeight * 0.85, behavior: "instant" }))
    const door = page.locator(".l-door")
    await expect.poll(() => door.evaluate((el) => getComputedStyle(el).clipPath)).toContain("inset")
    await own(page).getByRole("slider", { name: "Your rent, per person" }).evaluate((input) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "4000")
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await expect.poll(() => door.evaluate((el) => getComputedStyle(el).clipPath)).toBe("none")
  })
})

test.describe("getting around", () => {
  test("the header leads to each section, and the menu to everything else", async ({ page, isMobile }) => {
    await open(page)
    if (isMobile) {
      await page.getByRole("button", { name: "Open menu" }).click()
      const menu = page.getByRole("dialog")
      await expect(menu.getByRole("link", { name: "Near schools" })).toHaveAttribute("href", "/near")
      await menu.getByRole("link", { name: "Find a place" }).click()
      await expect(page).toHaveURL(/\/search$/)
      return
    }
    const banner = page.getByRole("banner")
    for (const [name, id] of [["Near campus", "campus"], ["Move-in cost", "cost"], ["For landlords", "own"], ["Find a place", "find"]] as const) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
      await banner.getByRole("link", { name, exact: true }).click()
      await expect.poll(() => top(page, id), { timeout: 5000 }).toBeLessThan(5)
      await expect(page.locator(`#${id} h2`).first()).toBeFocused()
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
    await banner.getByRole("link", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/login/)
  })

  test("saving a place counts up on the ring in the header, for guests and renters", async ({ page }) => {
    await open(page)
    const saved = page.getByRole("banner").getByRole("link", { name: /Saved/ })
    const count = async () => Number.parseInt((await saved.textContent())!.replace(/\D+/, ""))
    const before = await count()
    const heart = find(page).getByRole("button", { name: /^Save / }).first()
    const name = (await heart.getAttribute("aria-label"))!.replace("Save ", "")
    await heart.click()
    await expect(find(page).getByRole("button", { name: `Remove ${name} from saved` })).toHaveAttribute("aria-pressed", "true")
    await expect.poll(count).toBe(before + 1)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
    await saved.click()
    await expect(page.getByRole("article").filter({ hasText: name })).toBeVisible()
  })

  for (const role of [null, "renter", "landlord", "admin"] as const)
    test(`the header and the cards lead to real pages ${role ? `for ${role === "admin" ? "an" : "a"} ${role}` : "when signed out"}`, async ({ page, isMobile }) => {
      test.slow()
      if (role) await signInAs(page, role)
      await open(page)
      if (isMobile) await page.getByRole("button", { name: "Open menu" }).click()
      const pathsIn = (part: ReturnType<Page["locator"]>) => part.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")!))
      const header = await pathsIn(isMobile ? page.getByRole("dialog") : page.getByRole("banner"))
      if (isMobile) await page.keyboard.press("Escape")
      const cards = await pathsIn(find(page).getByRole("article").first())
      const paths = new Set([...header, ...cards].filter((path) => path.startsWith("/") && path !== "/"))
      expect(paths.size).toBeGreaterThan(2)
      for (const path of paths) {
        await page.goto(path)
        await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible()
        await expect(page.getByRole("heading", { name: /not found|couldn't find/i }), path).toHaveCount(0)
        // Nobody is shown a link that turns them away.
        if (role) expect(new URL(page.url()).pathname, path).toBe(new URL(path, page.url()).pathname)
      }
    })

  test("every link in the footer opens a page", async ({ page, isMobile }) => {
    test.skip(isMobile, "The same links on both layouts.")
    await open(page)
    const paths = await page.getByRole("contentinfo").getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")!))
    expect(paths.length).toBeGreaterThan(12)
    for (const path of new Set(paths)) {
      await page.goto(path)
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible()
      await expect(page.getByRole("heading", { name: /not found|couldn't find/i }), path).toHaveCount(0)
    }
  })

  test("someone who goes straight to the end is still there once everything has loaded", async ({ page }) => {
    await page.addInitScript(() => {
      const toTheEnd = () => {
        if (!document.querySelector("footer")) return requestAnimationFrame(toTheEnd)
        window.scrollTo(0, document.documentElement.scrollHeight)
        document.documentElement.dataset.went = String(document.documentElement.scrollHeight)
      }
      requestAnimationFrame(toTheEnd)
    })
    await page.goto("/")
    await expect(page.getByRole("heading", { name: /places? fits? you/ })).toBeAttached()
    await expect(page.getByRole("group", { name: "Schools" }).getByRole("button").first()).toBeAttached()
    const { grew, below } = await page.evaluate(() => {
      const { scrollHeight, dataset } = document.documentElement
      return { grew: scrollHeight - Number(dataset.went), below: scrollHeight - innerHeight - scrollY }
    })
    expect(grew).toBeGreaterThan(500)
    expect(Math.abs(below)).toBeLessThan(2)
  })

  test("tabbing into the footer brings the link out from under the landlords' part", async ({ page, isMobile }) => {
    test.skip(isMobile, "The footer only waits underneath on wide windows.")
    await open(page)
    await bring(page, "own")
    await own(page).getByRole("link", { name: "List your place" }).focus()
    await page.keyboard.press("Tab")
    const link = page.getByRole("contentinfo").getByRole("link").first()
    await expect(link).toBeFocused()
    // What's really on top where the link is.
    await expect
      .poll(() =>
        link.evaluate((el) => {
          const { left, top, width, height } = el.getBoundingClientRect()
          return el.contains(document.elementFromPoint(left + width / 2, top + height / 2))
        }),
      )
      .toBe(true)
  })

  test("the page's look stays on this page", async ({ page }) => {
    await open(page)
    await expect(page.locator("html")).toHaveAttribute("data-landing", "")
    await toEnd(page)
    await page.getByRole("contentinfo").getByRole("link", { name: "Renting safely" }).click()
    await expect(page.getByRole("heading", { level: 1, name: "Renting safely on Kasya" })).toBeVisible()
    await expect(page.locator("html")).not.toHaveAttribute("data-landing", "")
    expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("Figtree")
  })
})

test.describe("for everyone", () => {
  test("the page comes to rest", async ({ page }) => {
    await open(page)
    const moving = () => page.evaluate(() => document.getAnimations().filter(({ playState }) => playState === "running").map(({ effect }) => (effect as KeyframeEffect).target?.className))
    await expect.poll(moving, { timeout: 18_000 }).toEqual([])
  })

  test("no hidden street name is anywhere in the page", async ({ page }) => {
    await open(page)
    await bring(page, "campus")
    await expect(campus(page).getByRole("list", { name: /^Places near/ })).toBeAttached()
    expect(await page.content()).not.toMatch(/Arellano|Perez B|perez-b|MacArthur/i)
  })

  test("the focus ring is the same everywhere: blue, and yellow on the ink", async ({ page }) => {
    await open(page)
    // Focus that comes after a key press shows its ring.
    await page.keyboard.press("Tab")
    const ring = (control: ReturnType<Page["locator"]>) =>
      control.first().evaluate((el: HTMLElement) => {
        el.focus()
        const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(el)
        return `${outlineStyle} ${outlineWidth} ${outlineColor}`
      })
    const fit = page.locator("#fit")
    for (const control of [fit.getByRole("slider"), fit.getByRole("button"), fit.getByRole("combobox"), find(page).getByRole("combobox"), campus(page).getByRole("button")])
      await expect.poll(() => ring(control)).toBe("solid 2px rgb(43, 85, 224)")
    for (const control of [own(page).getByRole("slider"), own(page).getByRole("button"), own(page).getByRole("link", { name: "List your place" })])
      await expect.poll(() => ring(control)).toBe("solid 2px rgb(255, 207, 36)")
  })

  test("larger text stays on the screen", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await open(page)
    // What a phone's text setting does: every text a third larger, and nothing else.
    await page.evaluate(() => {
      const texts = [...document.querySelectorAll<HTMLElement>("body *")].map((el) => [el, getComputedStyle(el)] as const).map(([el, { fontSize, lineHeight }]) => [el, Number.parseFloat(fontSize), Number.parseFloat(lineHeight)] as const)
      for (const [el, size, line] of texts) {
        el.style.fontSize = `${size * 1.3}px`
        if (line) el.style.lineHeight = `${line * 1.3}px`
      }
    })
    for (const heading of await page.locator("h1, .l-page h2").all()) {
      const { right, screen } = await heading.evaluate((el) => {
        const text = document.createRange()
        text.selectNodeContents(el)
        return { right: text.getBoundingClientRect().right, screen: document.documentElement.clientWidth }
      })
      expect(right, (await heading.textContent())!).toBeLessThanOrEqual(screen)
    }
    // The width of the page itself is checked after every test.
  })

  test("with reduced motion everything is in place at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await open(page)
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length)).toBe(0)
    await expect(page.locator(".l-door")).toHaveCSS("clip-path", "none")
    for (const part of [".l-own-intro", ".l-own-rent", ".l-own-go", ".l-yours-text h3"]) await expect(page.locator(part)).toHaveCSS("opacity", "1")
    await expect(page.locator(".l-yours-hinge")).toHaveCSS("transform", "none")
    await page.getByRole("slider", { name: "Rent each, a month" }).fill("2000")
    await expect(page.locator('.l-card[data-size="best"]')).toHaveCSS("transform", "none")
  })

  test("nothing scrolls sideways at any width", async ({ page, isMobile }) => {
    test.skip(isMobile, "Sets its own widths.")
    // Opens the page six times.
    test.slow()
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 })
      await open(page)
      for (const id of ["top", "find", "inside", "campus", "cost", "own"]) {
        await bring(page, id)
        await page.waitForTimeout(150)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${id} at ${width}`).toBeLessThanOrEqual(0)
      }
    }
  })
})
