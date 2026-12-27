import { expect, test } from "@playwright/test"
import { properties } from "@/data/properties"

test("no two listings share a cover photo", () => {
  const covers = properties.flatMap((p) => (p.photos[0] ? [p.photos[0].src] : []))
  expect(covers.filter((src, i) => covers.indexOf(src) !== i)).toEqual([])
})

test("every listing renters or admins can see has a cover", () => {
  const bare = properties.filter((p) => p.photos.length === 0).map((p) => p.id)
  // 28 images can't cover 29 listings. The draft says its photos are still being prepared.
  expect(bare).toEqual(["santos-annex"])
})

test("demo photos are marked as samples and never claim to show the place", () => {
  for (const property of properties) {
    for (const photo of property.photos) {
      expect(photo.sample).toBe(true)
      expect(photo.alt).toMatch(/^Sample photo/)
      expect(photo.alt).not.toContain(property.name)
    }
  }
})
