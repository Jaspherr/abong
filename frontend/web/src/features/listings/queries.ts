import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { qk } from "@/lib/query"
import { listingsService, locationsService } from "@/services"
import type { Listing, SearchFilters, SearchResult } from "@/types"

export function useSearchListings(filters: SearchFilters) {
  return useQuery({
    queryKey: qk.search(filters),
    queryFn: () => listingsService.search(filters),
    placeholderData: keepPreviousData,
    // Kept through a long read of a listing, so Back finds the results where they were.
    gcTime: 30 * 60_000,
  })
}

/** A listing some list has already loaded. */
function seenListing(client: QueryClient, id: string): Listing | undefined {
  for (const [, data] of client.getQueriesData<SearchResult | Listing[]>({ queryKey: ["listings"] })) {
    const listings = Array.isArray(data) ? data : data?.listings
    const found = Array.isArray(listings) ? listings.find((listing) => listing.id === id) : undefined
    if (found) return found
  }
}

/** Opens with what a card already showed, so its cover has somewhere to land, then loads it fresh. */
export function useListing(id: string) {
  const client = useQueryClient()
  return useQuery({ queryKey: qk.listing(id), queryFn: () => listingsService.getListing(id), placeholderData: () => seenListing(client, id) })
}

export function useListings(ids: string[]) {
  return useQuery({
    queryKey: qk.listingsMany(ids),
    queryFn: () => listingsService.getMany(ids),
    placeholderData: keepPreviousData,
  })
}

export function useFeaturedListings() {
  return useQuery({ queryKey: qk.featured, queryFn: () => listingsService.getFeatured(6) })
}

/** What's open today for each property type. */
export function useOpenings() {
  return useQuery({ queryKey: qk.openings, queryFn: listingsService.getOpenings })
}

export function useSimilarListings(id: string) {
  return useQuery({ queryKey: qk.similar(id), queryFn: () => listingsService.getSimilar(id, 4) })
}

export function useNearbyPlaces(id: string) {
  return useQuery({ queryKey: qk.nearby(id), queryFn: () => listingsService.getNearbyPlaces(id) })
}

export function useMunicipalities() {
  return useQuery({ queryKey: qk.municipalities, queryFn: locationsService.listMunicipalities })
}

export function useUniversities() {
  return useQuery({ queryKey: qk.universities, queryFn: locationsService.listUniversities })
}
