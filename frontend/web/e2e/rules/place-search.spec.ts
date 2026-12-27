import { expect, test } from "@playwright/test"
import { landmarks, municipalities, otherTowns, universities } from "@/data/locations"
import { nearestTowns, searchPlaces, townNamed } from "@/lib/place-search"

const barangays = [
  { name: "Tapuac", municipalityId: "dagupan" },
  { name: "Poblacion", municipalityId: "lingayen" },
  { name: "Poblacion", municipalityId: "san-carlos" },
]
const data = { municipalities, universities, landmarks, barangays }
const find = (q: string) => searchPlaces(q, data, 8)

test("finds towns, schools and landmarks as before", () => {
  expect(find("dagupan")[0]).toMatchObject({ kind: "municipality", label: "Dagupan City" })
  expect(find("upang")[0]).toMatchObject({ kind: "university", slug: "phinma-upang" })
  expect(find("capitol")[0]).toMatchObject({ kind: "landmark", slug: "capitol" })
})

test("finds barangays that have listings, with their town", () => {
  expect(find("tapuac")).toMatchObject([{ kind: "barangay", label: "Tapuac", detail: "Barangay in Dagupan City", slug: "dagupan/tapuac" }])
  expect(find("poblacion").map((p) => p.slug)).toEqual(["lingayen/poblacion", "san-carlos/poblacion"])
  // "brgy" is how people write it, not part of the name.
  expect(find("brgy. tapuac")).toHaveLength(1)
})

test("a real town without listings is known by name, whatever the accents or 'Sta.'", () => {
  expect(townNamed("mangatarem", otherTowns)?.name).toBe("Mangatarem")
  expect(townNamed("Sta. Barbara", otherTowns)?.name).toBe("Santa Barbara")
  expect(townNamed("sto tomas", otherTowns)?.name).toBe("Santo Tomas")
  expect(townNamed("bolin", otherTowns)?.name).toBe("Bolinao")
  expect(townNamed("ba", otherTowns)).toBeUndefined()
  expect(townNamed("makati", otherTowns)).toBeUndefined()
})

test("all 48 cities and towns are covered once", () => {
  const names = [...municipalities, ...otherTowns].map((t) => t.name)
  expect(names).toHaveLength(48)
  expect(new Set(names).size).toBe(48)
  for (const { coordinates } of otherTowns) {
    expect(coordinates.lat).toBeGreaterThan(15.6)
    expect(coordinates.lat).toBeLessThan(16.5)
    expect(coordinates.lng).toBeGreaterThan(119.7)
    expect(coordinates.lng).toBeLessThan(121)
  }
})

test("nearby towns are the closest ones that have listings", () => {
  const malasiqui = otherTowns.find((t) => t.name === "Malasiqui")!
  const withListings = municipalities.filter((m) => m.id !== "san-carlos")
  expect(nearestTowns(malasiqui.coordinates, municipalities, 3)[0].id).toBe("san-carlos")
  expect(nearestTowns(malasiqui.coordinates, withListings, 3).map((t) => t.id)).not.toContain("san-carlos")
  expect(nearestTowns(malasiqui.coordinates, municipalities, 3)).toHaveLength(3)
})
