import type { Coordinates, Landmark, Municipality, PlaceSuggestion, University } from "@/types"
import { haversineKm } from "./geo"

/** Lower case, no accents or punctuation, and "Sta." and "Sto." written out, so names match however they're typed. */
const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[.,]/g, " ")
    .replace(/\bsta\b/g, "santa")
    .replace(/\bsto\b/g, "santo")
    .replace(/\s+/g, " ")
    .trim()

export const barangaySlug = (name: string) => normalize(name).replace(/\s+/g, "-")

export interface PlaceData {
  municipalities: Municipality[]
  universities: University[]
  landmarks: Landmark[]
  /** Only barangays that have a listing renters can see. */
  barangays: Array<{ name: string; municipalityId: string }>
}

/** Places that match what was typed, of the given kinds or of any kind. Names that start with it come first. */
export function searchPlaces(query: string, data: PlaceData, limit: number, kinds?: PlaceSuggestion["kind"][]): PlaceSuggestion[] {
  const q = normalize(query).replace(/^(brgy|barangay) /, "")
  const town = (id: string) => data.municipalities.find((m) => m.id === id)
  const towns: PlaceSuggestion[] = data.municipalities.map((m) => ({
    kind: "municipality",
    id: m.id,
    slug: m.slug,
    label: m.name,
    detail: m.kind === "city" ? "City" : "Town",
  }))
  const schools: PlaceSuggestion[] = data.universities.map((u) => ({
    kind: "university",
    id: u.id,
    slug: u.slug,
    label: u.shortName,
    detail: `${u.name}, ${town(u.municipalityId)?.name ?? "Pangasinan"}`,
  }))
  const landmarks: PlaceSuggestion[] = data.landmarks.map((l) => ({
    kind: "landmark",
    id: l.id,
    slug: l.id,
    label: l.name,
    detail: town(l.municipalityId)?.name ?? "Pangasinan",
  }))
  if (!q) {
    return kinds ? [...towns, ...schools, ...landmarks].filter((s) => kinds.includes(s.kind)) : [...towns.slice(0, 5), ...schools.slice(0, 3)]
  }

  const matching = [...towns, ...schools, ...landmarks].filter((s) => normalize(`${s.label} ${s.detail}`).includes(q))
  // By name only: matching the town as well would list every barangay in it.
  const barangays: PlaceSuggestion[] = data.barangays
    .filter((b) => normalize(b.name).includes(q))
    .map((b) => {
      const slug = `${town(b.municipalityId)?.slug ?? b.municipalityId}/${barangaySlug(b.name)}`
      return { kind: "barangay", id: slug, slug, label: b.name, detail: `Barangay in ${town(b.municipalityId)?.name ?? "Pangasinan"}` }
    })
  return [...matching, ...barangays]
    .filter((s) => !kinds || kinds.includes(s.kind))
    .sort((a, b) => Number(!normalize(a.label).startsWith(q)) - Number(!normalize(b.label).startsWith(q)))
    .slice(0, limit)
}

const MIN_TOWN_LETTERS = 3

/** The town someone has started typing, from a list of towns. */
export function townNamed<T extends { name: string }>(query: string, towns: readonly T[]): T | undefined {
  const q = normalize(query)
  return q.length < MIN_TOWN_LETTERS ? undefined : towns.find((t) => normalize(t.name).startsWith(q))
}

export const nearestTowns = <T extends { coordinates: Coordinates }>(from: Coordinates, towns: readonly T[], count: number): T[] =>
  [...towns].sort((a, b) => haversineKm(from, a.coordinates) - haversineKm(from, b.coordinates)).slice(0, count)
