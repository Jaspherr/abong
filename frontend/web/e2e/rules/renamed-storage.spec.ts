import { expect, test } from "@playwright/test"
import { STORAGE_KEYS, moveRenamedKeys } from "@/services/storage-keys"

/** Just enough of localStorage, with a limit like the browser's. */
function storage(saved: Record<string, string>, limit = Infinity) {
  const items = new Map(Object.entries(saved))
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    removeItem: (key: string) => void items.delete(key),
    setItem(key: string, value: string) {
      const used = [...items].reduce((sum, [k, v]) => (k === key ? sum : sum + k.length + v.length), 0)
      if (used + key.length + value.length > limit) throw new Error("QuotaExceededError")
      items.set(key, value)
    },
  }
}

const everything = () =>
  Object.fromEntries(Object.values(STORAGE_KEYS).map((key) => [key.replace("kasya:", "abong:"), `saved in ${key}`]))

test("everything saved under the old name is moved, and nothing is left behind", () => {
  const device = storage(everything())
  moveRenamedKeys(device)
  expect(Object.fromEntries(device.items)).toEqual(Object.fromEntries(Object.values(STORAGE_KEYS).map((key) => [key, `saved in ${key}`])))
})

test("what was saved under the new name is never replaced", () => {
  const device = storage({ "abong:session": "u-old", "kasya:session": "u-new" })
  moveRenamedKeys(device)
  expect(Object.fromEntries(device.items)).toEqual({ "kasya:session": "u-new" })
})

test("running it again, or with nothing saved, changes nothing", () => {
  const device = storage(everything())
  moveRenamedKeys(device)
  const once = Object.fromEntries(device.items)
  moveRenamedKeys(device)
  expect(Object.fromEntries(device.items)).toEqual(once)

  const empty = storage({ theme: "someone else's" })
  moveRenamedKeys(empty)
  expect(Object.fromEntries(empty.items)).toEqual({ theme: "someone else's" })
})

test("a store too big to hold twice still moves", () => {
  const photos = "x".repeat(4_000)
  const device = storage({ "abong:demo-db:v4": photos }, 5_000)
  moveRenamedKeys(device)
  expect(Object.fromEntries(device.items)).toEqual({ "kasya:demo-db:v4": photos })
})

test("nothing is lost when the browser refuses the new copy", () => {
  const device = storage({ "abong:session": "u-1" })
  const { setItem } = device
  device.setItem = (key, value) => {
    if (key.startsWith("kasya:")) throw new Error("QuotaExceededError")
    setItem(key, value)
  }
  moveRenamedKeys(device)
  expect(Object.fromEntries(device.items)).toEqual({ "abong:session": "u-1" })
})

test("the app's own words are renamed in the saved demo, and what people wrote is not", () => {
  const demo = {
    users: [{ email: "carla.ops@abong.example" }],
    notifications: [{ body: "Abong will look into it and may contact you." }],
    inquiries: [{ body: "Is this the same as Abong ni Lola?" }],
  }
  const device = storage({ "abong:demo-db:v4": JSON.stringify(demo) })
  moveRenamedKeys(device)
  expect(JSON.parse(device.items.get("kasya:demo-db:v4")!)).toEqual({
    users: [{ email: "carla.ops@kasya.example" }],
    notifications: [{ body: "Kasya will look into it and may contact you." }],
    inquiries: [{ body: "Is this the same as Abong ni Lola?" }],
  })
})
