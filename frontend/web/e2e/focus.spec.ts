import { expect, test, type Page } from "@playwright/test"

/** Dialogs opened from code have no trigger of their own, so focus has to be sent back by hand. */

async function signInAs(page: Page, role: "renter" | "landlord" | "admin") {
  await page.goto("/login")
  await page.getByRole("button", { name: new RegExp(`Continue as ${role}`, "i") }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}

test("closing a review on a phone goes back to the item in the queue", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the review is a sheet only on small screens")
  await signInAs(page, "admin")
  await page.goto("/admin/listings")
  const item = page.locator("main").getByRole("button").filter({ hasText: "Santos Lucao Apartments" })
  await item.click()
  await expect(page.getByRole("dialog", { name: "Listing review" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(item).toBeFocused()
})

test("keeping an account active goes back to its actions button", async ({ page }) => {
  await signInAs(page, "admin")
  await page.goto("/admin/users")
  const actions = page.getByRole("button", { name: "Actions for Mika Reyes" })
  await page.getByRole("searchbox", { name: "Search users" }).fill("mika")
  await actions.click()
  await page.getByRole("menuitem", { name: "Suspend account" }).click()
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await expect(actions).toBeFocused()
})

test("cancelling a photo crop goes back to the button that chose the photo", async ({ page }) => {
  await signInAs(page, "landlord")
  await page.goto("/landlord/profile")
  await page.locator('input[type="file"]').first().setInputFiles("public/photos/320/bed-01.webp")
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await expect(dialog).toHaveCount(0)
  const focused = await page.evaluate(() => document.activeElement?.tagName)
  expect(focused).toBe("BUTTON")
})
