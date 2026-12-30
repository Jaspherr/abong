/// <reference lib="dom" />
import { readFile, readdir } from "node:fs/promises"
import { expect, test, type Page } from "@playwright/test"

async function signInAs(page: Page, role: "renter" | "landlord" | "admin") {
  await page.goto("/login")
  await page.getByRole("button", { name: new RegExp(`Continue as ${role}`, "i") }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}

/** Picks a school or landmark in the "My campus or workplace" picker. */
async function setMyPlace(page: Page, typed: string, option: RegExp) {
  await page.getByRole("combobox", { name: "My campus or workplace" }).click()
  await page.getByPlaceholder(/UPang/).fill(typed)
  await page.getByRole("option", { name: option }).click()
}

const results = (page: Page) => page.getByRole("list", { name: "Rental search results" })

/**
 * Text that is too small, or too close in colour to what's behind it. Skips text over photos, whose
 * background can't be read from styles.
 */
const lowContrast = (page: Page, selector: string) =>
  page.evaluate((within) => {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 1
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!
    const rgba = (color: string) => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
      return [r, g, b, a / 255]
    }
    const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1)
    const luminance = ([r, g, b]: number[]) => {
      const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * x + 0.7152 * y + 0.0722 * z
    }
    const found: string[] = []
    for (const root of document.querySelectorAll(within)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const text = walker.currentNode.textContent?.trim()
        const el = walker.currentNode.parentElement
        if (!text || !el || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest(".sr-only, svg, [aria-hidden=true]")) continue
        const layers: number[][] = []
        let photo = false
        for (let node: Element | null = el; node; node = node.parentElement) {
          if (node.querySelector(":scope > div img, :scope > img") && node !== el && getComputedStyle(node).position === "relative") photo = true
          const layer = rgba(getComputedStyle(node).backgroundColor)
          if (layer[3] > 0) layers.push(layer)
          if (layer[3] === 1) break
        }
        if (photo) continue
        const ground = layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255, 1])
        const style = getComputedStyle(el)
        const size = Number.parseFloat(style.fontSize)
        const [a, b] = [luminance(over(rgba(style.color), ground)), luminance(ground)].sort((x, y) => y - x)
        const ratio = (a + 0.05) / (b + 0.05)
        const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
        if (ratio < (large ? 3 : 4.5) || size < 12) found.push(`${text.slice(0, 40)}: ${ratio.toFixed(2)}:1 at ${size}px`)
      }
    }
    return [...new Set(found)]
  }, selector)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear()
      sessionStorage.setItem("e2e-init", "1")
    }
  })
})

test.describe("listing facts", () => {
  test("no two results share a cover photo, and each cover says what it is", async ({ page }) => {
    await page.goto("/search")
    const cards = results(page).getByRole("article")
    await expect(cards.first()).toBeVisible()
    const covers = await cards.locator("img").evaluateAll((images) => images.map((img) => img.getAttribute("src")))
    expect(covers.length).toBeGreaterThan(0)
    expect(new Set(covers).size).toBe(covers.length)
    await expect(cards.getByText("Sample photo", { exact: true })).toHaveCount(covers.length)
    // The rest have no photo of the building, so they get a drawing that says so.
    await expect(cards.getByText("Drawing, not a photo", { exact: true })).toHaveCount((await cards.count()) - covers.length)
  })

  test("a school's typical rent keeps beds and whole units apart", async ({ page }) => {
    await page.goto("/near/phinma-upang")
    const figure = (label: string) => page.getByText(label, { exact: true }).locator("xpath=following-sibling::dd[1]")
    await expect(figure("Typical rent, whole unit")).toHaveText(/^₱[\d,]+$/)
    await expect(page.getByText("Typical rent", { exact: true })).toHaveCount(0)
    // Alaminos has too few places for either figure to mean anything.
    await page.goto("/near/psu-alaminos")
    await expect(page.getByText("Places within 5 km")).toBeVisible()
    await expect(page.getByText(/^Typical rent/)).toHaveCount(0)
  })

  test("open slots are the same number on the card, the listing and the landlord's pages", async ({ page }) => {
    await page.goto("/search?location=dagupan")
    const card = results(page).getByRole("article", { name: "Santos Boarding House" })
    await expect(card.getByText("3 slots open")).toBeVisible()
    await page.goto("/listing/santos-boarding-house")
    await expect(page.getByRole("region", { name: "Rooms and availability" }).getByText("3 of 8 slots open")).toBeVisible()
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties")
    const own = page.getByRole("article").filter({ hasText: "Santos Boarding House" })
    await expect(own.getByText("3 of 8 slots open")).toBeVisible()
    // The bar beside it counts the other way, so it has to say so.
    await expect(own.getByText("5 of 8 taken")).toBeVisible()
  })

  test("cards show the move-in cost, and results sort by it", async ({ page }) => {
    await page.goto("/search?sort=move-in")
    const lines = results(page).getByText(/^Estimated ₱[\d,]+ to move in$/)
    await expect(lines.first()).toBeVisible()
    const costs = (await lines.allTextContents()).map((text) => Number(text.replace(/\D/g, "")))
    expect(costs.length).toBeGreaterThan(20)
    expect(costs).toEqual([...costs].sort((a, b) => a - b))
    await expect(page.getByRole("combobox", { name: "Sort places" })).toHaveText("Lowest move-in cost")
  })

  test("the cost planner follows the chosen room and says where each number comes from", async ({ page }) => {
    await page.goto("/listing/santos-boarding-house")
    const costs = page.getByRole("region", { name: "Rent and move-in costs" })
    const line = (label: string) => costs.locator("dl > div").filter({ has: page.getByText(label, { exact: true }) })
    await expect(line("First payment")).toContainText("Estimated")
    await expect(line("Advance")).toContainText("Confirmed")
    const before = await line("First three months").textContent()
    await costs.getByRole("combobox", { name: "Room or unit" }).click()
    await page.getByRole("option", { name: /Studio A/ }).click()
    await expect(line("First three months")).not.toHaveText(before ?? "")
    // Studio A holds two, so its cost can be split.
    const alone = await line("Cost per person").textContent()
    await costs.getByRole("button", { name: "One more person" }).click()
    await expect(line("Cost per person")).not.toHaveText(alone ?? "")
    await expect(costs.getByRole("button", { name: "One more person" })).toBeDisabled()
  })

  test("suggested questions leave out what the listing already answers", async ({ page }) => {
    await signInAs(page, "renter")
    await page.goto("/listing/santos-boarding-house")
    await page.getByRole("button", { name: /^Message/ }).first().click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByLabel("Your message")).toBeVisible()
    await expect(dialog.getByRole("button", { name: /curfew|flood|included in the rent/i })).toHaveCount(0)
    await page.goto("/listing/palaming-bedspace")
    await page.getByRole("button", { name: /^Message/ }).first().click()
    await dialog.getByRole("button", { name: "Does the street flood in the rainy season?" }).click()
    await expect(dialog.getByLabel("Your message")).toHaveValue("Does the street flood in the rainy season?")
  })

  test("flooding is shown as the landlord's statement", async ({ page }) => {
    await page.goto("/listing/santos-boarding-house")
    const location = page.getByRole("region", { name: "Location" })
    await expect(location.getByText("The landlord says")).toBeVisible()
    await expect(location.getByText("Floods ankle-deep")).toBeVisible()
    await page.goto("/listing/palaming-bedspace")
    await expect(location.getByText("Not stated")).toHaveCount(2)
  })

  test("the photo viewer closes from a clear, thumb-sized button", async ({ page }) => {
    await page.goto("/listing/santos-boarding-house")
    await page.getByRole("button", { name: /^Open photo 1/ }).filter({ visible: true }).click()
    const viewer = page.getByRole("dialog")
    const close = viewer.getByRole("button", { name: "Close photos" })
    // Layout size, which the viewer's opening animation doesn't scale.
    expect(await close.evaluate((el) => Math.min((el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight))).toBeGreaterThanOrEqual(44)
    const look = await close.evaluate((el) => ({ background: getComputedStyle(el).backgroundColor, radius: Number.parseFloat(getComputedStyle(el).borderRadius) }))
    expect(look.background).toBe("rgb(23, 25, 28)")
    expect(look.radius).toBeGreaterThanOrEqual(22)
    const next = viewer.getByRole("button", { name: "Next photo" })
    expect(await next.evaluate((el) => (el as HTMLElement).offsetWidth)).toBeGreaterThanOrEqual(44)
    await page.keyboard.press("ArrowRight")
    const counter = viewer.getByText(/^2 \/ \d/)
    await expect(counter).toBeVisible()
    expect(await counter.evaluate((el) => el.getClientRects().length === 1 && (el as HTMLElement).offsetHeight < 30)).toBe(true)
    await page.keyboard.press("Escape")
    await expect(viewer).toHaveCount(0)
  })

  test("the phone bar shows the whole move-in cost", async ({ page, isMobile }) => {
    test.skip(!isMobile, "The bar is only on phones.")
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto("/listing/bonuan-view-condo")
      const cost = page.getByTestId("bar-move-in")
      await expect(cost).toHaveText(/₱[\d,]+ to move in/)
      expect(await cost.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    }
  })
})

test.describe("photos", () => {
  test("every sample photo has its smaller copies, and only those", async () => {
    const names = async (dir: string) => (await readdir(dir)).filter((file) => file.endsWith(".webp")).sort()
    const originals = await names("public/photos")
    expect(originals.length).toBeGreaterThan(0)
    for (const width of [320, 640]) {
      expect(await names(`public/photos/${width}`), `Run "npm run photos -w @kasya/web" to make the ${width}px copies`).toEqual(originals)
    }
  })

  test("small photos download a small copy", async ({ page }) => {
    const width = (src: string) => Number(/\/photos\/(\d+)\//.exec(src)?.[1] ?? 960)
    await signInAs(page, "landlord")
    await page.goto("/landlord/dashboard")
    const thumbnail = page.getByRole("region", { name: "Your properties" }).locator("img").first()
    await expect.poll(() => thumbnail.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/\/photos\//)
    expect(width(await thumbnail.evaluate((img: HTMLImageElement) => img.currentSrc))).toBe(320)

    await page.goto("/search")
    const card = results(page).locator("img").first()
    await expect.poll(() => card.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
    // The smallest copy that is still sharp on this screen.
    const { src, needed } = await card.evaluate((img: HTMLImageElement) => ({ src: img.currentSrc, needed: img.clientWidth * devicePixelRatio }))
    expect(width(src)).toBe([320, 640].find((w) => w >= needed) ?? 960)
  })
})

test.describe("places", () => {
  test("my campus is remembered and used for every distance", async ({ page }) => {
    await page.goto("/search")
    await setMyPlace(page, "lingayen", /PSU Lingayen/)
    const distances = results(page).getByText(/ from /)
    await expect(distances.first()).toContainText("from PSU Lingayen")
    expect((await distances.allTextContents()).every((text) => text.includes("from PSU Lingayen"))).toBe(true)

    await page.getByRole("combobox", { name: "Sort places" }).click()
    await page.getByRole("option", { name: "Nearest" }).click()
    // Rounded to half kilometres, because no address is shown here: "Under 500 m", "About 500 m", "About 1.5 km".
    const km = (text: string) => (text.startsWith("Under") ? 0 : Number.parseFloat(text.replace("About ", "")) / (/ m /.test(text) ? 1000 : 1))
    await expect(results(page).getByRole("article").first()).toContainText("Libsong Student Dorm")
    const sorted = (await distances.allTextContents()).map(km)
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b))

    // Kept on this device, on other pages and after a reload.
    await page.goto("/listing/santos-boarding-house")
    await expect(page.getByText(/^About [\d.]+ km from PSU Lingayen/).first()).toBeVisible()
  })

  test("compare measures every place from the same point", async ({ page }) => {
    await page.goto("/search")
    await expect(results(page)).toBeVisible()
    await page.goto("/favorites")
    await page.getByRole("button", { name: "Compare", exact: true }).click()
    const cells = page.getByRole("row", { name: /^Distance/ }).getByRole("cell")
    await expect(cells.first()).toContainText("from")
    // The table scrolls inside its own box, so the page never gets wider than the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    // Two places are saved to begin with, each near a different school.
    await setMyPlace(page, "capitol", /Provincial Capitol/)
    const count = await cells.count()
    expect(count).toBeGreaterThanOrEqual(2)
    await expect(cells.filter({ hasText: "Pangasinan Provincial Capitol" })).toHaveCount(count)
    // Rounded distances can tie, and then each of the nearest says so.
    const texts = await cells.allTextContents()
    const nearest = texts.filter((text) => text.includes("Nearest"))
    expect(nearest.length).toBeGreaterThan(0)
    expect(nearest.length).toBeLessThan(count)
    const km = (text: string) => Number.parseFloat(text.replace("About ", ""))
    expect(new Set(nearest.map(km))).toEqual(new Set([Math.min(...texts.map(km))]))
  })

  test("a real town without listings points to nearby ones", async ({ page }) => {
    await page.goto("/search")
    await page.getByRole("combobox", { name: "Where do you want to live?" }).click()
    await page.getByPlaceholder(/UPang/).fill("Bolinao")
    await expect(page.getByText("No listings in Bolinao yet")).toBeVisible()
    await page.getByRole("option", { name: /Alaminos City/ }).click()
    await expect(page).toHaveURL(/location=alaminos/)
  })

  test("a barangay with listings can be searched", async ({ page }) => {
    await page.goto("/search")
    await page.getByRole("combobox", { name: "Where do you want to live?" }).click()
    await page.getByPlaceholder(/UPang/).fill("tapuac")
    await page.getByRole("option", { name: /Tapuac/ }).click()
    await expect(page.getByRole("heading", { level: 1, name: /in Tapuac, Dagupan City/ })).toBeVisible()
    await expect(results(page).getByRole("article", { name: "Santos Residence Tapuac" })).toBeVisible()
  })

  test("a town with no results keeps the map on that town", async ({ page, isMobile }) => {
    await page.goto("/search?location=alaminos&types=dormitory")
    await expect(page.getByText("No places match your search")).toBeVisible()
    if (isMobile) await page.getByRole("button", { name: "Show rental map" }).click()
    // The map tile that holds Alaminos at zoom 13.
    const n = 2 ** 13
    const lat = (16.1554 * Math.PI) / 180
    const tile = `/13/${Math.floor(((119.9809 + 180) / 360) * n)}/${Math.floor(((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * n)}.png`
    await expect(page.locator(`img.leaflet-tile[src$="${tile}"]`)).toBeAttached()
  })

  test("places that crowd each other on the map share one marker, which zooms in", async ({ page, isMobile }) => {
    await page.goto("/search")
    await expect(results(page)).toBeVisible()
    if (isMobile) await page.getByRole("button", { name: "Show rental map" }).click()
    // Leaflet's own element has no size; the label inside it is what people see and tap.
    const markers = page.locator(".kasya-price-marker > span")
    const group = markers.filter({ hasText: /^\d+ from ₱[\d,]+$/ }).first()
    await expect(group).toBeVisible()
    const overlaps = () =>
      markers.evaluateAll((els) => {
        const boxes = els.map((el) => el.getBoundingClientRect())
        return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length
      })
    expect(await overlaps()).toBe(0)
    const before = await markers.count()
    await group.click()
    await expect.poll(() => markers.count()).not.toBe(before)
  })

  test("turning a tablet while the map is zooming causes no errors", async ({ page, isMobile }) => {
    test.skip(isMobile, "Starts from the wide layout, where the map is always on screen.")
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.goto("/search")
    await expect(page.locator(".kasya-price-marker > span").first()).toBeVisible()
    await page.waitForTimeout(500)
    await page.evaluate(() => document.querySelector<HTMLElement>(".leaflet-control-zoom-in")!.click())
    // The narrow layout removes the map while Leaflet is still finishing the zoom.
    await page.setViewportSize({ width: 820, height: 1180 })
    await expect(page.locator(".leaflet-container")).toHaveCount(0)
    await page.waitForTimeout(500)
    expect(errors).toEqual([])
  })

  test("the school's dot doesn't cover a price", async ({ page }) => {
    await page.goto("/near/phinma-upang")
    await expect(page.locator(".kasya-price-marker > span").first()).toBeVisible()
    await page.waitForTimeout(500)
    const covered = await page.evaluate(() => {
      const dot = document.querySelector(".kasya-place-marker > span")!.getBoundingClientRect()
      return [...document.querySelectorAll(".kasya-price-marker > span")]
        .filter((el) => {
          const label = el.getBoundingClientRect()
          return label.left < dot.right && dot.left < label.right && label.top < dot.bottom && dot.top < label.bottom
        })
        .map((el) => el.textContent)
    })
    expect(covered).toEqual([])
  })

  test("renters can filter by flooding and upstairs rooms", async ({ page }) => {
    await page.goto("/search")
    await page.getByRole("button", { name: /^Filters/ }).click()
    const sheet = page.getByRole("dialog")
    await sheet.getByRole("group", { name: "Street flooding" }).getByText("Never floods").click()
    await sheet.getByRole("button", { name: /^Show \d+ places?/ }).click()
    await expect(page).toHaveURL(/flood=never/)
    await expect(results(page).getByRole("article", { name: "Herrero Suites" })).toBeVisible()
    // Says ankle-deep, and hasn't said: neither is "never".
    await expect(results(page).getByRole("article", { name: "Santos Boarding House" })).toHaveCount(0)
    await expect(results(page).getByRole("article", { name: "Palaming Bedspace" })).toHaveCount(0)
    await page.goto("/search?upstairs=1")
    await expect(results(page).getByRole("article", { name: "Santos Boarding House" })).toBeVisible()
    await expect(results(page).getByRole("article", { name: "Ferrer Compound Rooms" })).toHaveCount(0)
  })
})

test.describe("layout and colour", () => {
  test("results start near the top, with the count said once", async ({ page, isMobile }) => {
    test.skip(isMobile, "The height target is for desktop.")
    await page.setViewportSize({ width: 1470, height: 900 })
    await page.goto("/search")
    const first = results(page).getByRole("article").first()
    await expect(first).toBeVisible()
    expect((await first.boundingBox())!.y).toBeLessThanOrEqual(224)
    const total = /^(\d+)/.exec((await page.getByRole("heading", { level: 1 }).innerText()).trim())![1]
    const said = (await page.getByRole("main").innerText()).match(new RegExp(`\\b${total}\\s+(place|result|rental|propert)`, "gi"))
    expect(said).toHaveLength(1)
    // The frame is what people see. The image in it is a little taller, so it can shift on hover.
    const photo = await first.locator("[data-photo]").first().boundingBox()
    expect(photo!.width / photo!.height).toBeCloseTo(1.6, 1)
  })

  test("small text and quiet colours stay readable", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    expect(await lowContrast(page, "header, main")).toEqual([])
    await page.goto("/near")
    await expect(page.getByRole("main").getByRole("link", { name: /PHINMA UPang/ })).toBeVisible()
    expect(await lowContrast(page, "main")).toEqual([])
    await signInAs(page, "landlord")
    await expect(page.getByRole("region", { name: "Needs you" }).getByText("Nicole Perez wants to visit")).toBeVisible()
    expect(await lowContrast(page, "header, main")).toEqual([])
  })

  test("gold appears only beside an open slot", async ({ page }) => {
    const goldWithoutSlot = () =>
      page.evaluate(() => {
        const gold = "rgb(217, 154, 11)"
        // A group only passes its colour on to the shapes inside it.
        return [...document.querySelectorAll("body *:not(g)")]
          .filter((el) => {
            const style = getComputedStyle(el)
            // A window that isn't lit is there but can't be seen.
            return [style.backgroundColor, style.color, style.borderTopColor, style.fill].includes(gold) && style.opacity !== "0"
          })
          .map((el) => {
            // A lit window is part of a drawing, so its words are beside the drawing.
            let near = el.closest("svg") ? el.closest("a, article, li, figure, section") : el.parentElement
            const words = () => `${near?.getAttribute("aria-label") ?? ""} ${near?.textContent?.trim() ?? ""}`
            // A wrapper with no words of its own is only there to place the light, so look at what it sits in.
            while (near && !words().trim()) near = near.parentElement
            return words()
          })
          .filter((text) => !/\d (?:slots?|rooms?|units?) open|\bopen\b|Available now|\d+ of \d+ taken/.test(text))
          .map((text) => text.slice(0, 60))
      })
    await page.goto("/search")
    await expect(results(page)).toBeVisible()
    expect(await page.locator(".bg-mango").count()).toBeGreaterThan(0)
    expect(await goldWithoutSlot()).toEqual([])
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    expect(await goldWithoutSlot()).toEqual([])
    await signInAs(page, "landlord")
    await expect(page.getByRole("region", { name: "Needs you" }).getByText("Nicole Perez wants to visit")).toBeVisible()
    expect(await goldWithoutSlot()).toEqual([])
    // Renters can't take a slot in a draft, so its house stays dark.
    const mine = page.getByRole("region", { name: "Your properties" }).getByRole("listitem")
    await expect(mine.filter({ hasText: "Santos Residence Tapuac" }).locator('[data-line-house="lit"]')).toHaveCount(1)
    await expect(mine.filter({ hasText: "Santos Annex" }).locator('[data-line-house="unlit"]')).toHaveCount(1)
  })

  test("removing a filter leaves keyboard focus where the filters are", async ({ page }) => {
    await page.goto("/search?availableNow=1&verifiedOnly=1")
    const verified = page.getByRole("button", { name: "Remove filter: Verified only" })
    await verified.focus()
    await page.keyboard.press("Enter")
    await expect(verified).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Remove filter: Available now" })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
  })

  test("filter titles keep a small gap from their helper text", async ({ page }) => {
    await page.goto("/search")
    await page.getByRole("button", { name: /^Filters/ }).click()
    const gaps = await page.getByRole("dialog").locator("fieldset").evaluateAll((groups) =>
      groups.flatMap((group) => {
        const help = group.querySelector("[data-help]")
        // The legend has no box of its own, only its text does.
        const title = group.querySelector("legend > span")
        return help && title ? [help.getBoundingClientRect().top - title.getBoundingClientRect().bottom] : []
      }),
    )
    expect(gaps.length).toBeGreaterThan(3)
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(4)
      expect(gap).toBeLessThanOrEqual(6)
    }
  })
})

test.describe("renter viewings", () => {
  test("an upcoming viewing can be moved, saved to a calendar and prepared for", async ({ page }) => {
    await signInAs(page, "renter")
    await page.goto("/viewings")
    const confirmed = page.getByRole("article").filter({ hasText: "Confirmed" }).first()
    const download = page.waitForEvent("download")
    await confirmed.getByRole("button", { name: /^Add to calendar/ }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/^viewing-.+\.ics$/)
    const text = await readFile(await file.path(), "utf8")
    expect(text).toContain("BEGIN:VCALENDAR")
    expect(text).toMatch(/DTSTART:\d{8}T\d{6}Z/)

    await page.getByText("What to check at a viewing").click()
    await expect(page.getByText("Run the taps and flush the CR")).toBeVisible()

    await confirmed.getByRole("button", { name: /^Change time/ }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("gridcell").getByRole("button", { disabled: false }).last().click()
    await dialog.getByText("10:00 AM").click()
    await dialog.getByRole("button", { name: "Send new time" }).click()
    await expect(page.getByText("New time requested")).toBeVisible()
  })
})

test.describe("landlord pages", () => {
  test("sections filled only by defaults ask to be checked", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/new")
    const nav = page.getByRole("navigation", { name: "Form sections" })
    await expect(nav.getByText("Check defaults")).toHaveCount(3)
    await nav.getByRole("link", { name: /House rules/ }).click()
    await expect(nav.getByText("Check defaults")).toHaveCount(2)
    await page.getByLabel(/^Advance/).fill("2")
    await expect(nav.getByText("Check defaults")).toHaveCount(1)
  })

  test("a landlord can state flooding and floor level", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/santos-residence-tapuac")
    await page.getByRole("tab", { name: "Property details" }).click()
    await expect(page.getByRole("combobox", { name: /Street flooding/ })).toHaveText("Never floods")
    await page.getByRole("combobox", { name: /Street flooding/ }).click()
    await page.getByRole("option", { name: "Not stated" }).click()
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByText("Changes saved")).toBeVisible()
    await page.goto("/listing/santos-residence-tapuac")
    await expect(page.getByRole("region", { name: "Location" }).getByText("Not stated")).toHaveCount(1)
  })

  test("availability is reviewed and confirmed in one go", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties")
    await page.getByRole("button", { name: "Review and confirm all" }).click()
    const dialog = page.getByRole("dialog")
    const place = dialog.getByRole("listitem").filter({ hasText: "Santos Boarding House" })
    await expect(place.getByText("3 of 8 slots open")).toBeVisible()
    await dialog.getByRole("button", { name: /^Confirm all/ }).click()
    await expect(page.getByText(/^Availability confirmed for \d+ properties$/)).toBeVisible()
    await expect(dialog).toHaveCount(0)
  })

  test("listings live on the properties page, with views and inquiries", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/listings")
    await expect(page).toHaveURL(/\/landlord\/properties$/)
    const card = page.getByRole("article").filter({ hasText: "Santos Boarding House" })
    await expect(card.getByText("Views")).toBeVisible()
    await expect(card.getByText("Inquiries")).toBeVisible()
    await expect(page.getByRole("link", { name: "Listings", exact: true })).toHaveCount(0)
  })

  test("page titles line up across the landlord pages", async ({ page, isMobile }) => {
    test.skip(isMobile, "Every page is full width on phones.")
    await page.setViewportSize({ width: 1440, height: 900 })
    await signInAs(page, "landlord")
    const lefts = new Set<number>()
    for (const path of ["dashboard", "properties", "viewings", "renters", "reviews", "verification", "profile"]) {
      await page.goto(`/landlord/${path}`)
      const title = page.getByRole("heading", { level: 1 })
      await expect(title).toBeVisible()
      lefts.add(Math.round((await title.boundingBox())!.x))
    }
    expect([...lefts]).toHaveLength(1)
  })
})

test.describe("admin queues", () => {
  test("the longest wait comes first, and late items say so", async ({ page }) => {
    await signInAs(page, "admin")
    const queue = page.getByRole("region", { name: "Verifications waiting" })
    await expect(queue.getByRole("listitem").first()).toContainText("Waiting 3 days, past target")
    await page.goto("/admin/verifications")
    const rows = page.getByRole("list", { name: "Verification requests" }).getByRole("listitem")
    await expect(rows.first()).toContainText("Waiting 3 days, past target")
    await expect(rows.last()).toContainText(/Waiting (\d+ hours|1 day)$/)
    await page.goto("/admin/listings")
    await expect(page.getByRole("list", { name: "Listings" }).getByRole("listitem").first()).toContainText("Waiting 3 days, past target")
  })

  test("editing a listing that's waiting doesn't restart its wait", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/santos-lucao-apartment")
    await page.getByRole("tab", { name: "Property details" }).click()
    await page.getByLabel(/^Short headline/).fill("Two-bedroom apartments in quiet Lucao")
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByText("Changes saved")).toBeVisible()
    await signInAs(page, "admin")
    await page.goto("/admin/listings")
    const row = page.getByRole("list", { name: "Listings" }).getByRole("listitem").filter({ hasText: "Santos Lucao" })
    await expect(row).toContainText("Waiting 1 day")
  })

  test("the submitted details are on screen before any scrolling", async ({ page, isMobile }) => {
    test.skip(isMobile, "On phones the review scrolls in a sheet.")
    await page.setViewportSize({ width: 1440, height: 800 })
    await signInAs(page, "admin")
    await page.goto("/admin/listings?review=lingayen-beach-apartment")
    const review = page.getByRole("region", { name: "Listing review" })
    const bar = review.getByRole("button", { name: "Approve" })
    await expect(bar).toBeVisible()
    const limit = (await bar.boundingBox())!.y
    for (const label of ["Address", "Rent", "Advance", "Deposit", "Units"]) {
      const fact = review.getByText(label, { exact: true }).locator("xpath=following-sibling::dd[1]")
      await expect(fact).toBeInViewport({ ratio: 1 })
      const box = await fact.boundingBox()
      expect(box!.y + box!.height).toBeLessThanOrEqual(limit)
    }
  })

  test("the note opens only for a decision that needs one", async ({ page }) => {
    await signInAs(page, "admin")
    await page.goto("/admin/listings?review=lingayen-beach-apartment")
    await expect(page.getByRole("button", { name: "Approve" })).toBeVisible()
    await expect(page.getByLabel("Note to landlord")).toHaveCount(0)
    await page.getByRole("button", { name: "Request changes" }).click()
    await expect(page.getByLabel("Note to landlord")).toBeFocused()
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect(page.getByLabel("Note to landlord")).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Request changes" })).toBeFocused()
  })

  test("health metrics share one row and one width", async ({ page, isMobile }) => {
    await signInAs(page, "admin")
    await page.goto("/admin/analytics")
    const metrics = page.getByRole("region", { name: "Marketplace health" }).getByRole("listitem")
    await expect(metrics).toHaveCount(3)
    const boxes = await metrics.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
    expect(new Set(boxes.map((b) => Math.round(b.width))).size).toBe(1)
    expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(isMobile ? 3 : 1)
  })
})

test.describe("loading", () => {
  const PAGES = {
    guest: ["/", "/search", "/search?near=phinma-upang", "/for-landlords", "/near", "/near/phinma-upang", "/listing/santos-boarding-house", "/landlord/l1"],
    renter: ["/overview", "/favorites", "/inquiries", "/viewings"],
    landlord: ["/landlord/dashboard", "/landlord/properties", "/landlord/properties/santos-boarding-house", "/landlord/inquiries", "/landlord/viewings", "/landlord/renters"],
    admin: ["/admin", "/admin/listings", "/admin/verifications", "/admin/reports", "/admin/reviews", "/admin/analytics"],
  } as const

  for (const [role, paths] of Object.entries(PAGES)) {
    test(`nothing jumps while ${role} pages load`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.addInitScript(() => {
        const shifts: number[] = []
        Object.assign(window, { shifts })
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<PerformanceEntry & { value: number; hadRecentInput: boolean }>) {
            if (!entry.hadRecentInput) shifts.push(entry.value)
          }
        }).observe({ type: "layout-shift", buffered: true })
      })
      if (role !== "guest") await signInAs(page, role as "renter")
      const jumped: string[] = []
      for (const path of paths) {
        await page.goto(path)
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
        await page.waitForTimeout(900)
        const total = await page.evaluate(() => (window as unknown as { shifts: number[] }).shifts.reduce((sum, value) => sum + value, 0))
        // A pixel or two of text settling is fine. A block moving is not.
        if (total > 0.005) jumped.push(`${path} ${total.toFixed(3)}`)
      }
      expect(jumped).toEqual([])
    })
  }
})
