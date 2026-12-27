import { places } from "@/services"
import type { PlaceSuggestion, SearchFilters } from "@/types"

type PlaceFilters = Pick<SearchFilters, "location" | "barangay" | "near">

/** Converts the URL's place values into the suggestion shown in the picker. */
export function placeFromFilters({ location, barangay, near }: PlaceFilters): PlaceSuggestion | null {
  if (near) {
    const school = places.university(near)
    if (school) return { kind: "university", id: school.id, slug: school.slug, label: school.shortName, detail: school.name }
    const landmark = places.landmark(near)
    if (landmark) return { kind: "landmark", id: landmark.id, slug: landmark.id, label: landmark.name, detail: "" }
  }
  const town = location ? places.municipality(location) : undefined
  if (!town) return null
  const name = barangay && places.barangayName(town.id, barangay)
  if (name) return { kind: "barangay", id: `${town.slug}/${barangay}`, slug: `${town.slug}/${barangay}`, label: `${name}, ${town.name}`, detail: "" }
  return { kind: "municipality", id: town.id, slug: town.slug, label: town.name, detail: "" }
}

export function placeToFilters(place: PlaceSuggestion | null): PlaceFilters {
  if (place?.kind === "municipality") return { location: place.slug, barangay: undefined, near: undefined }
  if (place?.kind === "barangay") {
    const [location, barangay] = place.slug.split("/")
    return { location, barangay, near: undefined }
  }
  return { location: undefined, barangay: undefined, near: place?.slug }
}
