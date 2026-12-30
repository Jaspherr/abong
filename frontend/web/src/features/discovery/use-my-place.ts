import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useMemo, useSyncExternalStore } from "react"
import { myPlaceService } from "@/services"
import type { PlaceSuggestion } from "@/types"
import { placeFromFilters } from "./place-filters"

/** The renter's campus or workplace. Services measure every listing from it, so changing it refetches them. */
export function useMyPlace() {
  const client = useQueryClient()
  const slug = useSyncExternalStore(myPlaceService.subscribe, myPlaceService.get)

  const place = useMemo(() => (slug ? placeFromFilters({ near: slug }) : null), [slug])
  const setPlace = useCallback(
    (next: PlaceSuggestion | null) => {
      myPlaceService.set(next?.slug ?? null)
      void client.invalidateQueries({ queryKey: ["listings"] })
      void client.invalidateQueries({ queryKey: ["landlords"] })
    },
    [client],
  )
  return { place, setPlace }
}
