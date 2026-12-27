import { expect, test } from "@playwright/test"
import { properties } from "@/data/properties"
import { coverPhoto } from "@/lib/cover"
import { PHOTO_WIDTHS, photoSrcSet } from "@/lib/photo-sizes"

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
      expect(photo.sample).toBe(photo.src.includes("exterior") ? "building" : "room")
      expect(photo.alt).toMatch(/^Sample photo/)
      expect(photo.alt).not.toContain(property.name)
    }
  }
})

test("a stock room never fronts a listing, but a stock building or the landlord's own photo can", () => {
  const photo = (sample?: "building" | "room") => ({ id: "p", src: "p.webp", alt: "", sample })
  expect(coverPhoto({ photos: [photo("room"), photo("building")] })).toBeUndefined()
  expect(coverPhoto({ photos: [] })).toBeUndefined()
  expect(coverPhoto({ photos: [photo("building"), photo("room")] })?.sample).toBe("building")
  expect(coverPhoto({ photos: [photo()] })).toEqual(photo())
})

test("a sample photo offers its smaller copies, and an uploaded one has none", () => {
  expect(PHOTO_WIDTHS).toEqual([320, 640])
  expect(photoSrcSet("/photos/bed-01.webp")).toBe("/photos/320/bed-01.webp 320w, /photos/640/bed-01.webp 640w, /photos/bed-01.webp 960w")
  expect(photoSrcSet("data:image/webp;base64,AAAA")).toBeUndefined()
})
