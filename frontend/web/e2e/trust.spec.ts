/// <reference lib="dom" />
import { expect, test, type Page } from "@playwright/test"

/** Phase P0 of the December 2026 improvement brief: things renters rely on being true. */

const DAY = 24 * 60 * 60 * 1000

async function signInAs(page: Page, role: "renter" | "landlord" | "admin") {
  await page.goto("/login")
  await page.getByRole("button", { name: new RegExp(`Continue as ${role}`, "i") }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}

/** Lets the demo save itself, as any visit does, then comes back some days later. */
async function returnAfter(page: Page, days: number) {
  await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("kasya:demo-db")))
  await page.clock.install({ time: Date.now() + days * DAY })
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear()
      sessionStorage.setItem("e2e-init", "1")
    }
  })
})

test.describe("A-01 filter dialog", () => {
  for (const [width, height] of [[360, 640], [390, 844], [768, 1024], [1440, 900]]) {
    test(`stays put while every option is used at ${width}px`, async ({ page, isMobile }) => {
      await page.setViewportSize({ width, height })
      await page.goto("/search")
      await page.getByRole("button", { name: /^Filters/ }).click()
      const dialog = page.getByRole("dialog")
      await expect(dialog.getByRole("heading", { name: "Refine your search" })).toBeInViewport({ ratio: 1 })
      // Read in one go, because this runs after every single option.
      const inPlace = async () => {
        const now = await dialog.evaluate((el) => {
          const box = el.getBoundingClientRect()
          const visible = [...el.querySelectorAll("h2, button")]
            .filter((node) => {
              const { top, bottom } = node.getBoundingClientRect()
              return top >= Math.max(0, box.top) && bottom <= Math.min(window.innerHeight, box.bottom)
            })
            .map((node) => node.textContent?.trim())
          return { scrollTop: el.scrollTop, fixed: ["Refine your search", "Close", "Clear all"].filter((name) => visible.includes(name)) }
        })
        expect(now).toEqual({ scrollTop: 0, fixed: ["Refine your search", "Close", "Clear all"] })
      }

      const chips = dialog.locator("label:has(input[type=checkbox]), label:has(input[type=radio])")
      expect(await chips.count()).toBeGreaterThan(20)
      for (const chip of await chips.all()) {
        await (isMobile ? chip.tap() : chip.click())
        await inPlace()
      }
      if (isMobile) return
      // Keyboard: focus alone is what used to scroll the dialog.
      for (const input of await dialog.locator("input[type=checkbox], input[type=radio]").all()) {
        await input.focus()
        await page.keyboard.press("Space")
        await inPlace()
      }
    })
  }
})

test.describe("A-02 viewings and time", () => {
  test("a renter's past viewings leave Upcoming, and confirmed ones ask what happened", async ({ page, isMobile }) => {
    await signInAs(page, "renter")
    await page.goto("/viewings")
    await expect(page.getByLabel("2 upcoming viewings")).toBeVisible()

    await returnAfter(page, 5)
    await page.goto("/viewings")
    await expect(page.getByLabel("1 upcoming viewing")).toBeVisible()
    await expect(page.getByRole("article").filter({ hasText: "Santos Boarding House" })).toHaveCount(0)
    await page.goto("/overview")
    await expect(page.getByText("1 coming up")).toBeVisible()

    await page.goto("/viewings")
    await page.getByRole("button", { name: /^Past/ }).click()
    const visit = page.getByRole("article").filter({ hasText: "Santos Boarding House" })
    await expect(visit.getByText("Did this viewing happen?")).toBeVisible()
    await expect(visit.getByRole("button", { name: "Rescheduled" })).toBeVisible()
    if (isMobile) {
      for (const answer of ["Yes", "No", "Rescheduled"]) {
        expect((await visit.getByRole("button", { name: answer, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
    }
    await expect(visit.getByRole("button", { name: "Cancel" })).toHaveCount(0)
    await visit.getByRole("button", { name: "Yes" }).click()
    await expect(visit.getByText("Did this viewing happen?")).toHaveCount(0)
    // Only the landlord marking it completed opens a review.
    await expect(visit.getByRole("button", { name: "Review the viewing" })).toHaveCount(0)
  })

  test("a landlord can't confirm a request whose time has passed", async ({ page }) => {
    await signInAs(page, "landlord")
    await expect(page.getByRole("region", { name: "Needs you" }).getByText("Nicole Perez wants to visit")).toBeVisible()

    await returnAfter(page, 5)
    await page.goto("/landlord/dashboard")
    const todo = page.getByRole("region", { name: "Needs you" })
    await expect(todo.getByText("Did Mika Reyes's viewing happen?")).toBeVisible()
    await expect(todo.getByText("wants to visit")).toHaveCount(0)
    await expect(page.getByRole("region", { name: "Coming up" }).getByText("No viewings scheduled.")).toBeVisible()
    await expect(page.getByRole("link", { name: /Viewings.*waiting for a reply/ })).toHaveCount(0)

    await page.goto("/landlord/viewings")
    await expect(page.getByText("No requests waiting")).toBeVisible()
    await page.getByRole("tab", { name: /Past/ }).click()
    const expired = page.getByRole("article").filter({ hasText: "Nicole Perez" })
    await expect(expired.getByText("Expired")).toBeVisible()
    await expect(page.getByRole("button", { name: "Confirm", exact: true })).toHaveCount(0)

    const visit = page.getByRole("article").filter({ hasText: "Mika Reyes" })
    await visit.getByRole("button", { name: "No", exact: true }).click()
    await expect(visit.getByText("Didn't happen")).toBeVisible()
  })

  test("a new time can't be sent for a day that has passed", async ({ page }) => {
    await signInAs(page, "landlord")
    await returnAfter(page, 5)
    await page.goto("/landlord/viewings")
    await page.getByRole("tab", { name: /Past/ }).click()
    await page.getByRole("article").filter({ hasText: "Nicole Perez" }).getByRole("button", { name: "Suggest a new time" }).click()
    await expect(page.getByRole("dialog").getByRole("button", { name: "Send new time" })).toBeDisabled()
  })
})

test.describe("A-03 availability freshness", () => {
  for (const days of [0, 60]) {
    test(`every place under Verified and available now earns it, ${days} days on`, async ({ page }) => {
      await page.goto("/")
      if (days) {
        await returnAfter(page, days)
        await page.goto("/")
      }
      const section = page.getByRole("region", { name: "Verified and available now" })
      await expect(section.getByRole("article").first()).toBeVisible()
      const now = Date.now() + days * DAY
      for (const card of await section.getByRole("article").all()) {
        await expect(card.getByText("Verified", { exact: true }).first()).toBeAttached()
        await expect(card.getByText(/open|Available now/).first()).toBeVisible()
        const confirmed = (await card.getByText(/^Confirmed /).textContent())!.replace("Confirmed ", "")
        const age = Math.min(...[0, 1].map((back) => Math.abs(now - Date.parse(`${confirmed}, ${new Date(now).getFullYear() - back}`)))) / DAY
        expect(age).toBeLessThanOrEqual(22)
      }

      await page.goto("/search")
      await expect(page.getByRole("list", { name: "Rental search results" })).toBeVisible()
      const total = await page.getByRole("article").count()
      const stale = await page.getByText(/^Last confirmed [A-Z][a-z]{2} \d/).count()
      expect(stale).toBeGreaterThan(0)
      expect(stale).toBeLessThan(total / 3)
    })
  }

  test("the section is left out when nothing qualifies", async ({ page }) => {
    await page.goto("/")
    await page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("kasya:demo-db")))
    // Runs before the app does: the page being left saves its own copy on the way out.
    await page.addInitScript(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("kasya:demo-db"))!
      const db = JSON.parse(localStorage.getItem(key)!)
      for (const p of db.properties) p.availabilityConfirmedAt = new Date(Date.now() - 40 * 86_400_000).toISOString()
      localStorage.setItem(key, JSON.stringify(db))
    })
    await page.reload()
    await expect(page.getByRole("heading", { name: "Find the space that fits you." })).toBeAttached()
    await expect(page.getByRole("heading", { name: "Verified and available now" })).toHaveCount(0)
  })
})

test.describe("A-04 street names", () => {
  const STREETS = /Arellano|Perez B|perez-b|MacArthur/i

  test("no listing shows its street to a visitor", async ({ page, isMobile }) => {
    test.skip(isMobile, "Same content on both layouts.")
    await page.goto("/search")
    await expect(page.getByRole("list", { name: "Rental search results" })).toBeVisible()
    const paths = await page.getByRole("article").getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")!))
    expect(paths.length).toBeGreaterThan(15)
    const check = async (tab: Page, path: string) => {
      expect(path).not.toMatch(STREETS)
      await tab.goto(path)
      await expect(tab.getByRole("heading", { name: "Rooms and availability" })).toBeVisible()
      expect(await tab.locator("body").innerText()).not.toMatch(STREETS)
      expect(await tab.title()).not.toMatch(STREETS)
      await expect(tab.getByRole("region", { name: /Map showing the approximate area/ })).toBeVisible()
    }
    // Every listing, three tabs at a time.
    const queue = [...paths]
    const tabs = [page, await page.context().newPage(), await page.context().newPage()]
    await Promise.all(tabs.map(async (tab) => {
      for (let path = queue.shift(); path; path = queue.shift()) await check(tab, path)
    }))
  })

  test("the street appears once a viewing there is confirmed, and goes when signed out", async ({ page }) => {
    await signInAs(page, "renter")
    await page.goto("/listing/santos-boarding-house")
    await expect(page.getByText("Arellano St., Brgy. Poblacion Oeste")).toBeVisible()
    // The distance is exact for them too, and rounded for everyone else.
    await expect(page.getByText(/^\d+ m from PHINMA UPang/)).toBeVisible()
    await page.goto("/listing/bautista-apartments")
    await expect(page.getByText("Brgy. Nancayasan, Urdaneta City, Pangasinan")).toBeVisible()
    await page.goto("/profile")
    await page.getByRole("main").getByRole("button", { name: "Sign out" }).click()
    // Leaving sooner would cut the sign-out short.
    await expect(page.getByText("You're signed out")).toBeVisible()
    await page.goto("/listing/santos-boarding-house")
    await expect(page.getByText("Brgy. Poblacion Oeste, Dagupan City, Pangasinan")).toBeVisible()
    await expect(page.getByText("Arellano")).toHaveCount(0)
    await expect(page.getByText(/^(Under|About) 500 m from PHINMA UPang/).first()).toBeVisible()
  })
})

test.describe("A-05 scroll position", () => {
  const y = (page: Page) => page.evaluate(() => Math.round(window.scrollY))
  const toBottom = async (page: Page) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect.poll(() => y(page)).toBeGreaterThan(800)
  }

  test("links, sign-in and reloads start at the top", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("contentinfo")).toBeAttached()
    await toBottom(page)
    await page.getByRole("contentinfo").getByRole("link", { name: "Renting safely" }).click()
    await expect(page.getByRole("heading", { level: 1, name: "Renting safely on Kasya" })).toBeVisible()
    expect(await y(page)).toBe(0)

    await page.getByRole("banner").getByRole("link", { name: /Kasya/i }).first().click()
    await expect(page.getByRole("heading", { level: 1, name: /Find your place/ })).toBeVisible()
    await expect.poll(() => y(page)).toBe(0)

    await toBottom(page)
    await page.reload()
    await expect(page.getByRole("heading", { level: 1, name: /Find your place/ })).toBeVisible()
    await page.waitForTimeout(600)
    expect(await y(page)).toBe(0)

    await toBottom(page)
    await signInAs(page, "renter")
    await page.waitForTimeout(600)
    expect(await y(page)).toBe(0)
  })

  test("Back returns to the same place in the results", async ({ page }) => {
    await page.goto("/search")
    await expect(page.getByRole("list", { name: "Rental search results" })).toBeVisible()
    const card = page.getByRole("article").nth(10)
    await card.scrollIntoViewIfNeeded()
    const before = await y(page)
    expect(before).toBeGreaterThan(400)
    await card.getByRole("link").click()
    await expect(page.getByRole("heading", { name: "Rooms and availability" })).toBeVisible()
    expect(await y(page)).toBe(0)
    await page.goBack()
    await expect(card).toBeInViewport()
    await expect.poll(() => y(page)).toBe(before)
  })

  test("in-page links still go to their section, and filters don't jump the page", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("contentinfo").getByRole("link", { name: "Report a listing" }).click()
    await expect(page).toHaveURL(/#reporting$/)
    await expect(page.getByRole("heading", { name: "Reporting a listing" })).toBeInViewport()

    await page.goto("/search?availableNow=1&verifiedOnly=1")
    await expect(page.getByRole("list", { name: "Rental search results" })).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 120))
    // Clicked from script: Playwright would scroll the chip into view first and hide a jump.
    await page.getByRole("button", { name: "Remove filter: Verified only" }).evaluate((el) => (el as HTMLElement).click())
    await expect(page).not.toHaveURL(/verifiedOnly/)
    expect(await y(page)).toBe(120)
  })
})

test.describe("A-06 and A-07 maps", () => {
  const tileZoom = (page: Page) =>
    page.locator(".leaflet-tile").evaluateAll((tiles) => Math.max(...tiles.map((t) => Number(new URL((t as HTMLImageElement).src).pathname.split("/")[1]))))

  test("the page scrolls straight past the listing map until it's clicked", async ({ page, isMobile }) => {
    test.skip(isMobile, "Wheel scrolling needs a mouse.")
    await page.goto("/listing/santos-boarding-house")
    const map = page.getByRole("region", { name: /Map showing/ })
    await map.scrollIntoViewIfNeeded()
    await expect(page.locator(".leaflet-tile").first()).toBeAttached()
    await page.waitForTimeout(400)
    const zoom = await tileZoom(page)
    const box = (await map.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    const start = await page.evaluate(() => window.scrollY)
    await page.mouse.wheel(0, 200)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(start + 100)
    await page.waitForTimeout(400)
    expect(await tileZoom(page)).toBe(zoom)

    await map.scrollIntoViewIfNeeded()
    const again = (await map.boundingBox())!
    await page.mouse.move(again.x + 40, again.y + again.height - 60)
    await page.mouse.click(again.x + again.width / 2, again.y + 30)
    const held = await page.evaluate(() => window.scrollY)
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 400)
      await page.waitForTimeout(120)
    }
    expect(await page.evaluate(() => window.scrollY)).toBe(held)
    // Zooming out stops at the province.
    expect(await page.locator(".leaflet-control-zoom-out").getAttribute("aria-disabled")).toBe("true")
    await expect.poll(async () => page.locator(".leaflet-tile").evaluateAll((t) => Math.min(...t.map((x) => Number(new URL((x as HTMLImageElement).src).pathname.split("/")[1]))))).toBeGreaterThanOrEqual(9)

    // Leaving the map hands the wheel back to the page.
    await page.mouse.move(5, 300)
    const back = (await map.boundingBox())!
    await page.mouse.move(back.x + back.width / 2, back.y + back.height / 2)
    await page.mouse.wheel(0, 200)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(held + 100)
  })

  test("one finger scrolls the page over the listing map", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Touch only.")
    await page.goto("/listing/santos-boarding-house")
    const surface = page.locator(".leaflet-container")
    await expect(surface).toBeAttached()
    expect(await surface.evaluate((el) => getComputedStyle(el).touchAction)).toContain("pan-y")
  })

  test("nothing covers the zoom buttons on the search map", async ({ page, isMobile }) => {
    await page.goto("/search")
    if (isMobile) await page.getByRole("button", { name: "Show rental map" }).click()
    for (const name of ["Zoom in", "Zoom out"]) {
      const button = page.getByRole("button", { name })
      await expect(button).toBeInViewport({ ratio: 1 })
      const box = (await button.boundingBox())!
      if (isMobile) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
      const covered = await button.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return [[2, 2], [r.width - 2, 2], [r.width / 2, r.height / 2], [2, r.height - 2], [r.width - 2, r.height - 2]].some(
          ([x, y]) => !el.contains(document.elementFromPoint(r.left + x, r.top + y)) && !document.elementFromPoint(r.left + x, r.top + y)?.closest(".leaflet-control-zoom"),
        )
      })
      expect(covered).toBe(false)
    }
    await expect(page.getByText("Location preview")).toHaveCount(0)
  })
})

test.describe("A-08 curfew and visitor filters", () => {
  test("filter, combine, survive a reload and come off as chips", async ({ page }) => {
    await page.goto("/search")
    await page.getByRole("button", { name: /^Filters/ }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("group", { name: "Curfew" }).getByText("No curfew", { exact: true }).click()
    // Santos Residence Tapuac is the one seeded landlord who states there's no curfew.
    await dialog.getByRole("button", { name: "Show 1 place" }).click()
    await expect(page).toHaveURL(/curfew=none/)
    await expect(page.getByRole("link", { name: "Santos Residence Tapuac" })).toBeVisible()

    await page.goto("/search?curfew=late&types=dormitory")
    await expect(page.getByRole("heading", { level: 1, name: /3 places/ })).toBeVisible()
    await expect(page.getByRole("link", { name: "Mayombo Ladies' Rooms" })).toHaveCount(0)
    await page.reload()
    await page.getByRole("button", { name: "Remove filter: Curfew 10 PM or later" }).click()
    await expect(page.getByRole("heading", { level: 1, name: /4 places/ })).toBeVisible()

    await page.goto("/search?visitors=allowed&location=dagupan")
    await expect(page.getByRole("button", { name: "Remove filter: Visitors allowed" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Mayombo Ladies' Rooms" })).toHaveCount(0)
    await expect(page.getByRole("link", { name: "Caranglaan Family House" })).toBeVisible()
  })

  test("an unstated curfew is shown as unstated", async ({ page }) => {
    await page.goto("/listing/caranglaan-house")
    const rules = page.getByRole("region", { name: "House rules" })
    await expect(rules.getByText("Curfew not stated")).toBeVisible()
  })

  test("a landlord's unanswered curfew isn't saved as no curfew", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/santos-lucao-apartment")
    await page.getByRole("button", { name: /Property details/ }).or(page.getByRole("tab", { name: /Property details/ })).click()
    const curfew = page.getByRole("combobox", { name: "Curfew" })
    await expect(curfew).toHaveText("Not stated")
    await page.getByLabel(/^Short headline/).fill("Quiet two-bedroom units near the bypass road")
    await page.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByText("Changes saved")).toBeVisible()
    await page.goto("/listing/santos-lucao-apartment")
    await expect(page.getByRole("region", { name: "House rules" }).getByText("Curfew not stated")).toBeVisible()
  })
})

test("A-09 terms and privacy open from register without losing the form", async ({ page, context }) => {
  await page.goto("/register")
  await page.getByLabel(/^Full name/).fill("Ana Cruz")
  for (const [link, heading] of [["Terms of Use", "Terms of Use"], ["Privacy Policy", "Privacy Policy"]]) {
    const opened = context.waitForEvent("page")
    await page.getByRole("link", { name: new RegExp(link) }).click()
    const tab = await opened
    await expect(tab.getByRole("heading", { level: 1, name: heading })).toBeVisible()
    await expect(tab.getByText(/Draft demo text/)).toBeVisible()
    await tab.close()
  }
  await expect(page.getByLabel(/^Full name/)).toHaveValue("Ana Cruz")
  await expect(page.getByRole("checkbox")).not.toBeChecked()
})

test.describe("the app's new name", () => {
  /** Puts everything on this device back under the old name, as the app left it before December 2026. */
  const asBeforeTheRename = (page: Page) =>
    page.addInitScript(() => {
      if (sessionStorage.getItem("e2e-old-name")) return
      sessionStorage.setItem("e2e-old-name", "1")
      for (const key of Object.keys(localStorage).filter((k) => k.startsWith("kasya:"))) {
        localStorage.setItem(key.replace("kasya:", "abong:"), localStorage.getItem(key)!.replaceAll("carla.ops@kasya.example", "carla.ops@abong.example"))
        localStorage.removeItem(key)
      }
    })

  test("a returning visitor is still signed in, and keeps what they saved", async ({ page }) => {
    await signInAs(page, "renter")
    await page.goto("/listing/santos-boarding-house")
    const save = page.getByRole("button", { name: /^(Save Santos Boarding House|Remove Santos Boarding House from saved)$/ }).filter({ visible: true }).first()
    const wasSaved = (await save.getAttribute("aria-label"))!.startsWith("Remove")
    await save.click()
    const now = page.getByRole("button", { name: wasSaved ? "Save Santos Boarding House" : "Remove Santos Boarding House from saved" })
    await expect(now.filter({ visible: true }).first()).toBeVisible()
    await page.evaluate(() => localStorage.setItem("kasya:my-place", "phinma-upang"))
    await page.waitForFunction(() => localStorage.getItem("kasya:demo-db:v4") !== null)

    await asBeforeTheRename(page)
    await page.goto("/listing/santos-boarding-house")
    await expect(now.filter({ visible: true }).first()).toBeVisible()
    await page.goto("/profile")
    await expect(page).toHaveURL(/\/profile$/)
    const keys = await page.evaluate(() => Object.keys(localStorage))
    expect(keys.filter((key) => key.startsWith("abong:"))).toEqual([])
    expect(await page.evaluate(() => localStorage.getItem("kasya:my-place"))).toBe("phinma-upang")
  })

  test("the admin signs in with the new address, on a new device and on one with old data", async ({ page }) => {
    const signIn = async () => {
      await page.goto("/login")
      await page.getByLabel("Email").fill("carla.ops@kasya.example")
      await page.getByLabel("Password", { exact: true }).fill("demo-password")
      await page.getByRole("button", { name: "Sign in", exact: true }).click()
      await expect(page).toHaveURL(/\/admin$/)
    }
    await signIn()
    await page.evaluate(() => localStorage.removeItem("kasya:session"))
    await page.goto("/")
    await page.waitForFunction(() => localStorage.getItem("kasya:demo-db:v4") !== null)
    await asBeforeTheRename(page)
    await signIn()
  })
})
