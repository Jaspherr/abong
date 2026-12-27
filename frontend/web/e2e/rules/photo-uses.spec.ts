import { expect, test } from "@playwright/test"
import { photoUses } from "@/lib/photo-uses"

const place = (id: string, landlordId: string, ...srcs: string[]) => ({ id, landlordId, name: id, status: "active" as const, photos: srcs.map((src, i) => ({ id: `${id}-${i}`, src, alt: "" })) })

test("lists the other listings that use the same photo, and which photo it is", () => {
  const mine = place("mine", "l1", "a.webp", "b.webp")
  const theirs = place("theirs", "l2", "c.webp", "b.webp")
  const sister = place("sister", "l1", "b.webp")
  expect(photoUses(mine, [mine, theirs, sister])).toEqual([
    {
      photo: 2,
      listings: [
        { id: "theirs", name: "theirs", status: "active", sameLandlord: false },
        { id: "sister", name: "sister", status: "active", sameLandlord: true },
      ],
    },
  ])
})

test("a listing that repeats its own photo isn't a match", () => {
  const mine = place("mine", "l1", "a.webp", "a.webp")
  expect(photoUses(mine, [mine, place("other", "l2", "z.webp")])).toEqual([])
})
