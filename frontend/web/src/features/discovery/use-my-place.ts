import { useQueryClient } from "@tanstack/react-query"
import { useSyncExternalStore } from "react"
import { myPlaceService } from "@/services"
import type { PlaceSuggestion } from "@/types"
import { placeFromFilters } from "./place-filters"

/** The renter's campus or workplace. Services measure every listing from it, so changing it refetches them. */
export function useMyPlace() {
  const client = useQueryClient()
  const slug = useSyncExternalStore(myPlaceService.subscribe, myPlaceService.get)

  return {
    place: slug ? placeFromFilters({ near: slug }) : null,
    setPlace: (next: PlaceSuggestion | null) => {
      myPlaceService.set(next?.slug ?? null)
      void client.invalidateQueries({ queryKey: ["listings"] })
      void client.invalidateQueries({ queryKey: ["landlords"] })
    },
  }
}
