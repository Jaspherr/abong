import { slotCounts } from "@/lib/availability"
import { NEAR_RADIUS_KM, WALKABLE_KM } from "@/lib/geo"
import { cheapestUnit } from "@/lib/move-in"
import { barangaySlug, nearestTowns, searchPlaces, townNamed } from "@/lib/place-search"
import type { Coordinates, Municipality, OtherTown, PlaceSuggestion, RentalUnit, University } from "@/types"
import { db } from "./mock/db"
import { respond } from "./mock/latency"
import { isPublic, shownDistance } from "./visibility"

export interface MunicipalityWithCount extends Municipality {
  listingCount: number
  /** Slots someone could move into today. */
  openSlots: number
  priceFrom: number | null
}

/** Barangays that have a listing renters can see, each once. */
function listedBarangays() {
  const found = new Map<string, { name: string; municipalityId: string }>()
  for (const { address } of db.properties.filter(isPublic)) {
    found.set(`${address.municipalityId}/${barangaySlug(address.barangay)}`, { name: address.barangay, municipalityId: address.municipalityId })
  }
  return [...found.values()]
}

const NEARBY_TOWNS = 3

/** Synchronous lookups — reference data that would ship with the client or be cached long-term. */
export const places = {
  municipality: (id: string) => db.municipalities.find((m) => m.id === id || m.slug === id),
  university: (idOrSlug: string) => db.universities.find((u) => u.id === idOrSlug || u.slug === idOrSlug),
  landmark: (id: string) => db.landmarks.find((l) => l.id === id),
  municipalityName: (id: string) => db.municipalities.find((m) => m.id === id)?.name ?? id,

  /** Resolve a URL `near` value to a label + point. */
  anchor(slug: string): { label: string; coordinates: Coordinates } | undefined {
    const university = places.university(slug)
    if (university) return { label: university.shortName, coordinates: university.coordinates }
    const landmark = places.landmark(slug)
    if (landmark) return { label: landmark.name, coordinates: landmark.coordinates }
    return undefined
  },

  barangayName(municipalityId: string, slug: string) {
    return listedBarangays().find((b) => b.municipalityId === municipalityId && barangaySlug(b.name) === slug)?.name
  },

  suggest(query: string, kinds?: PlaceSuggestion["kind"][], limit = 8): PlaceSuggestion[] {
    const { municipalities, universities, landmarks } = db
    return searchPlaces(query, { municipalities, universities, landmarks, barangays: listedBarangays() }, limit, kinds)
  },

  /** A real town being searched for that has no listings, with the nearest towns that do. */
  townWithoutListings(query: string): { town: OtherTown; nearby: Municipality[] } | null {
    const town = townNamed(query, db.otherTowns)
    if (!town) return null
    const listed = db.municipalities.filter((m) => activeListingsIn(m.id).length > 0)
    return { town, nearby: nearestTowns(town.coordinates, listed, NEARBY_TOWNS) }
  },

  /** The closest towns to one, leaving out itself and any without listings. */
  nearbyTowns(municipalityId: string): Municipality[] {
    const town = places.municipality(municipalityId)
    if (!town) return []
    const listed = db.municipalities.filter((m) => m.id !== town.id && activeListingsIn(m.id).length > 0)
    return nearestTowns(town.coordinates, listed, NEARBY_TOWNS)
  },
}

function activeListingsIn(municipalityId: string) {
  return db.properties.filter((p) => isPublic(p) && p.address.municipalityId === municipalityId)
}

export interface UniversityWithRent extends University {
  listingCount: number
  /** Places close enough to walk from that someone could move into today. */
  openNearby: number
  /** The lowest rent among places in range, with how it's charged. Null when there are none. */
  lowestRent: Pick<RentalUnit, "monthlyRent" | "pricing"> | null
}

export const locationsService = {
  listMunicipalities(): Promise<MunicipalityWithCount[]> {
    return respond(() =>
      db.municipalities
        .map((m) => {
          const list = activeListingsIn(m.id)
          // Same rule as a listing's "from" price: open units first, so a town isn't advertised at a taken room's rent.
          const rents = list.flatMap((p) => cheapestUnit(p.units)?.monthlyRent ?? [])
          return { ...m, listingCount: list.length, openSlots: slotCounts(list.flatMap((p) => p.units)).open, priceFrom: rents.length ? Math.min(...rents) : null }
        })
        .sort((a, b) => b.listingCount - a.listingCount),
    )
  },

  listUniversities(): Promise<UniversityWithRent[]> {
    return respond(() =>
      db.universities.map((u) => {
        // Matches what the school's page lists: places in range, even across a town line.
        const near = db.properties.filter((p) => isPublic(p) && shownDistance(p, u.coordinates).distanceKm <= NEAR_RADIUS_KM)
        const [cheapest] = near.flatMap((p) => cheapestUnit(p.units) ?? []).sort((a, b) => a.monthlyRent - b.monthlyRent)
        const openNearby = near.filter((p) => shownDistance(p, u.coordinates).distanceKm <= WALKABLE_KM && slotCounts(p.units).open > 0).length
        return { ...u, listingCount: near.length, openNearby, lowestRent: cheapest ? { monthlyRent: cheapest.monthlyRent, pricing: cheapest.pricing } : null }
      }),
    )
  },

  getUniversity(slug: string): Promise<University | null> {
    return respond(() => places.university(slug) ?? null)
  },
}
