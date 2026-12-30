import { expect, test, type Page } from "@playwright/test"

/** The tools added in P2: a copied room, shared photos, the landlord panel, the family summary and notes. */

async function signInAs(page: Page, role: "renter" | "landlord" | "admin") {
  await page.goto("/login")
  await page.getByRole("button", { name: new RegExp(`Continue as ${role}`, "i") }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}

test.describe("F-14 duplicate a room", () => {
  test("a copy keeps the details, starts empty and takes the next name", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/landlord/properties/santos-annex")
    const rooms = page.locator("main").getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Duplicate / }) })
    await expect(rooms.first()).toBeVisible()
    const before = await rooms.count()
    const source = (await rooms.first().getByRole("button", { name: /^Duplicate / }).getAttribute("aria-label"))!.replace("Duplicate ", "")

    await rooms.first().getByRole("button", { name: /^Edit / }).click()
    const dialog = page.getByRole("dialog")
    const rent = await dialog.getByLabel(/^(Rent per person|Monthly rent)/).inputValue()
    await dialog.getByRole("button", { name: "Cancel" }).click()

    const button = page.getByRole("button", { name: `Duplicate ${source}`, exact: true })
    await button.click()
    await expect(dialog.getByRole("heading", { name: `Duplicate ${source}` })).toBeVisible()
    await expect(dialog.getByLabel(/^(Rent per person|Monthly rent)/)).toHaveValue(rent)
    await expect(dialog.getByLabel(/^(Beds taken|Current occupants)/)).toHaveValue("0")
    const name = await dialog.getByLabel(/^Unit name/).inputValue()
    expect(name).not.toBe(source)
    await dialog.getByRole("button", { name: "Add unit" }).click()
    await expect(rooms).toHaveCount(before + 1)
    await expect(page.getByRole("button", { name: `Edit ${name}`, exact: true })).toBeVisible()
    await expect(button).toBeFocused()
  })
})

test.describe("F-17 photos used elsewhere", () => {
  test("moderation names the other listing, and says when there is none", async ({ page }) => {
    await signInAs(page, "admin")
    await page.goto("/admin/listings?review=psu-alaminos-rooms")
    const shared = page.getByRole("region", { name: "Photos used elsewhere" })
    await expect(shared).toContainText("is also used by")
    await expect(shared).toContainText("a different landlord")
    const link = shared.getByRole("link").first()
    const other = (await link.textContent())!
    await link.click()
    await expect(page.getByRole("heading", { name: other, level: 2 })).toBeVisible()

    // The landlord replaces the sample photos with one of their own.
    await expect.poll(() => page.evaluate(() => localStorage.getItem("kasya:demo-db:v4"))).not.toBeNull()
    await page.addInitScript(() => {
      const db = JSON.parse(localStorage.getItem("kasya:demo-db:v4")!) as { properties: { id: string; photos: object[] }[] }
      db.properties.find((p) => p.id === "santos-lucao-apartment")!.photos = [{ id: "own", src: "/photos/bed-01.webp?own", alt: "Photo of the apartment" }]
      localStorage.setItem("kasya:demo-db:v4", JSON.stringify(db))
    })
    await page.goto("/admin/listings?review=santos-lucao-apartment")
    await expect(shared).toContainText("No other listing uses these photos")
    await expect(shared).toContainText("exact copies")
  })
})

test.describe("F-18 landlord case panel", () => {
  test("everything about one landlord is in one place", async ({ page }) => {
    await signInAs(page, "admin")
    await page.goto("/admin/landlords")
    await page.getByRole("searchbox", { name: "Search landlords" }).fill("teresita")
    const open = page.getByRole("button", { name: "Open case for Teresita Santos" })
    await open.click()
    const panel = page.getByRole("dialog", { name: "Teresita Santos" })
    for (const heading of ["Verification", "Properties", "Reports", "Decisions"]) {
      await expect(panel.getByRole("heading", { name: new RegExp(`^${heading}`) })).toBeVisible()
    }
    await expect(panel.getByRole("link", { name: "Santos Boarding House" })).toHaveAttribute("href", "/admin/listings?review=santos-boarding-house")
    await page.keyboard.press("Escape")
    await expect(panel).toBeHidden()
    await expect(open).toBeFocused()
  })

  test("it opens from a report", async ({ page }) => {
    await signInAs(page, "admin")
    await page.goto("/admin/reports?review=r-2")
    await page.getByRole("button", { name: /^Open case for / }).click()
    await expect(page.getByRole("dialog").getByRole("link", { name: "Palaming Bedspace" })).toBeVisible()
  })

  test("it opens from a listing under review", async ({ page }) => {
    await signInAs(page, "admin")
    await page.goto("/admin/listings?review=psu-alaminos-rooms")
    await page.getByRole("button", { name: /^Open case for / }).click()
    await expect(page.getByRole("dialog").getByRole("link", { name: "Alaminos Student Rooms" })).toBeVisible()
  })
})

test.describe("F-08 family summary", () => {
  test("one page has the costs, rules, landlord checks and what to do before paying", async ({ page }) => {
    await page.goto("/listing/santos-boarding-house")
    const costs = page.locator("#costs")
    await costs.getByLabel("Room or unit").click()
    await page.getByRole("option", { name: /^Room 201/ }).click()
    const firstPayment = await costs.locator("dl > div").filter({ hasText: "First payment" }).first().locator("dd").textContent()
    await costs.getByRole("link", { name: "Summary for your family" }).click()

    await expect(page.getByRole("heading", { level: 1, name: "Santos Boarding House" })).toBeVisible()
    await expect(page).toHaveTitle(/^Summary of Santos Boarding House/)
    for (const name of ["Where it is", "What it costs", "House rules", "The landlord", "Before anyone pays"]) {
      await expect(page.getByRole("region", { name })).toBeVisible()
    }
    // The room picked on the listing is the one priced here.
    const money = page.getByRole("region", { name: "What it costs" })
    await expect(money).toContainText("Room 201")
    await expect(money.locator("dl > div").filter({ hasText: "First payment" }).first().locator("dd")).toHaveText(firstPayment!)
    await expect(money).toContainText("Estimated")
    // A guest gets no street here either.
    await expect(page.getByRole("region", { name: "Where it is" })).toContainText("once a viewing is confirmed")
    await expect(page.locator("main")).not.toContainText("Arellano")
  })

  test("printing leaves out the menus and buttons", async ({ page }) => {
    await page.goto("/listing/santos-boarding-house/summary")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible()
    await page.emulateMedia({ media: "print" })
    await expect(page.locator("header").filter({ has: page.getByRole("link", { name: /Kasya/i }) })).toBeHidden()
    await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeHidden()
    await expect(page.getByRole("button", { name: "Share" })).toBeHidden()
    await expect(page.locator("main")).toContainText("/listing/santos-boarding-house")
    await expect(page.locator("main")).toContainText("fictional")
  })

  test("a listing that isn't there says so", async ({ page }) => {
    await page.goto("/listing/no-such-place/summary")
    await expect(page.getByRole("heading", { level: 1, name: "This listing isn't available" })).toBeVisible()
  })
})

test.describe("F-09 recently viewed and private notes", () => {
  test("places you open are listed newest first, and can be cleared", async ({ page }) => {
    for (const id of ["ferrer-compound", "psu-lingayen-dorm"]) {
      await page.goto(`/listing/${id}`)
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    }
    await page.goto("/favorites")
    const recent = page.getByRole("region", { name: "Recently viewed" })
    await expect(recent.getByRole("heading", { level: 3 })).toHaveText([/Libsong Student Dorm/, /Ferrer Compound Rooms/])
    await expect(recent).toContainText("Only on this device")
    await recent.getByRole("button", { name: "Clear" }).click()
    await expect(recent).toBeHidden()
    await page.reload()
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(recent).toBeHidden()
  })

  test("a note stays with the place, on this device", async ({ page }) => {
    await page.goto("/listing/santos-boarding-house")
    await page.getByRole("button", { name: "Add a private note" }).click()
    const box = page.getByLabel("Your private note")
    await expect(box).toBeFocused()
    await expect(page.getByText("Only on this device. The landlord can't see it.")).toBeVisible()
    await box.fill("Near the jeep stop. Ask about the CR.")
    await page.getByRole("button", { name: "Save note" }).click()
    const edit = page.getByRole("button", { name: "Edit your note" })
    await expect(edit).toBeFocused()

    await page.goto("/favorites")
    const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Santos Boarding House" }) })
    await expect(card).toContainText("Near the jeep stop. Ask about the CR.")

    await page.goto("/listing/santos-boarding-house")
    await edit.click()
    await box.fill("")
    await page.getByRole("button", { name: "Save note" }).click()
    await expect(page.getByRole("button", { name: "Add a private note" })).toBeFocused()
    await expect(page.getByText("Near the jeep stop")).toHaveCount(0)
  })

  test("a landlord looking at a listing gets no renter's note", async ({ page }) => {
    await signInAs(page, "landlord")
    await page.goto("/listing/santos-boarding-house")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(page.getByRole("button", { name: "Add a private note" })).toHaveCount(0)
  })
})

test.describe("F-10 your home", () => {
  test("a current stay shows what the renter needs day to day", async ({ page }) => {
    await signInAs(page, "renter")
    await page.goto("/overview")
    const home = page.getByRole("region", { name: "Your home" })
    await expect(home.getByRole("article", { name: /Ferrer Compound Rooms/ })).toBeVisible()
    for (const label of ["Rent", "Bills", "Deposit", "Curfew", "Visitors", "Minimum stay"]) {
      await expect(home.locator("dt", { hasText: new RegExp(`^${label}$`) })).toBeVisible()
    }
    await expect(home).toContainText("10:00 PM")
    await expect(home).toContainText("Your signed agreement is what counts")
    await expect(home.getByRole("link", { name: "Summary for your family" })).toHaveAttribute("href", /\/listing\/ferrer-compound\/summary/)
  })
})

test("saved places never look empty while they load", async ({ page }) => {
  await signInAs(page, "renter")
  await page.addInitScript(() => {
    const seen = window as unknown as { sawEmpty: boolean }
    seen.sawEmpty = false
    // The demo's delays are random. Make the first few requests slow and the rest quick.
    const slow = Number(new URLSearchParams(location.search).get("slow"))
    let calls = 0
    Math.random = () => (calls++ < slow ? 0.999 : 0)
    new MutationObserver(() => {
      if (document.body?.textContent?.includes("A little room for possibility")) seen.sawEmpty = true
    }).observe(document, { childList: true, subtree: true })
  })
  for (let slow = 0; slow < 6; slow++) {
    await page.goto(`/favorites?slow=${slow}`)
    await expect(page.locator("main").getByRole("article").first()).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { sawEmpty: boolean }).sawEmpty)).toBe(false)
  }
})

test.describe("on a phone", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "touch screens only"))

  test("a small card shows its whole price and availability", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await signInAs(page, "renter")
    await page.goto("/listing/linoc-apartment")
    await expect(page.getByRole("heading", { level: 1, name: "Linoc Apartment" })).toBeVisible()
    await page.goto("/favorites")
    const card = page.getByRole("region", { name: "Recently viewed" }).getByRole("article")
    for (const text of ["₱6,500 / month", "Available now"]) {
      const line = card.getByText(text).last()
      await expect(line).toBeVisible()
      expect(await line.evaluate((el) => el.scrollWidth <= el.clientWidth || getComputedStyle(el).display === "inline")).toBe(true)
      // One line high, so neither is split in two.
      expect(await line.evaluate((el) => el.getClientRects().length)).toBe(1)
    }
  })

  test("main buttons are tall enough to tap", async ({ page }) => {
    await signInAs(page, "landlord")
    for (const path of ["/landlord/dashboard", "/landlord/properties", "/landlord/renters", "/landlord/profile"]) {
      await page.goto(path)
      await expect(page.locator("main [data-slot=button]").first()).toBeVisible()
      const short = await page.locator("main [data-slot=button][data-variant=default]").evaluateAll((all) =>
        all.filter((el) => el.checkVisibility() && el.getBoundingClientRect().height < 44).map((el) => el.textContent),
      )
      expect(short, path).toEqual([])
    }
  })
})

test.describe("when requests fail", () => {
  /** Every demo answer is copied before it's sent, so breaking the copy fails the request. */
  const breakRequests = (page: Page) =>
    page.addInitScript(() =>
      document.addEventListener("DOMContentLoaded", () => {
        const copy = window.structuredClone
        Object.assign(window, { mend: () => (window.structuredClone = copy) })
        window.structuredClone = () => {
          throw new Error("offline")
        }
      }),
    )

  test("the landlord's dashboard doesn't claim there is nothing to do", async ({ page }) => {
    await signInAs(page, "landlord")
    await breakRequests(page)
    await page.goto("/landlord/dashboard")
    const retry = page.locator("main").getByRole("button", { name: "Try again" })
    await expect(retry).toBeVisible()
    await expect(page.getByText(/all caught up/i)).toHaveCount(0)
    await page.evaluate(() => (window as unknown as { mend: () => void }).mend())
    await retry.click()
    await expect(page.getByRole("region", { name: "Needs you" }).getByText("Nicole Perez wants to visit")).toBeVisible()
  })

  test("a school page says so and can be tried again", async ({ page }) => {
    await breakRequests(page)
    await page.goto("/near/phinma-upang")
    const retry = page.locator("main").getByRole("button", { name: "Try again" })
    await expect(retry).toBeVisible()
    await page.evaluate(() => (window as unknown as { mend: () => void }).mend())
    await retry.click()
    await expect(page.getByRole("heading", { level: 1, name: /PHINMA UPang/ })).toBeVisible()
  })
})

test("a very long name with no spaces never makes a phone scroll sideways", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only")
  const KEY = "kasya:demo-db:v4"
  const name = "Kagandahangloobngmgapamantasangdormitoryo"
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto("/")
  await page.waitForFunction((key) => localStorage.getItem(key), KEY)
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!) as { properties: { name: string; units: { name: string }[] }[] }
  for (const property of saved.properties) {
    property.name = name
    for (const unit of property.units) unit.name = `${name} ${unit.name}`
  }
  await page.addInitScript(([key, value]) => localStorage.setItem(key!, value!), [KEY, JSON.stringify(saved)])
  const fits = async (path: string) => {
    await page.goto(path)
    await expect(page.locator("main").getByText(name).filter({ visible: true }).first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBe(0)
  }
  for (const path of ["/search", "/listing/santos-boarding-house", "/listing/santos-boarding-house/summary"]) await fits(path)
  await signInAs(page, "landlord")
  for (const path of ["/landlord/dashboard", "/landlord/properties/santos-boarding-house"]) await fits(path)
  await signInAs(page, "renter")
  await fits("/viewings")
})
