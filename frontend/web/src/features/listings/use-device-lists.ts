import { useSyncExternalStore } from "react"
import { listingNotesService, recentlyViewedService } from "@/services"

/** Ids of the listings opened on this device, newest first. */
export const useRecentlyViewed = () => useSyncExternalStore(recentlyViewedService.subscribe, recentlyViewedService.get)

/** The renter's notes on this device, by listing id. */
export const useListingNotes = () => useSyncExternalStore(listingNotesService.subscribe, listingNotesService.get)
