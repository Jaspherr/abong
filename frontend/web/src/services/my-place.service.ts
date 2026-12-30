import { STORAGE_KEYS } from "./storage-keys"

/**
 * The renter's campus or workplace, kept on this device only. Listings are measured from it, so
 * their distances can be compared. Holds the slug of a school or landmark.
 */
const MY_PLACE_KEY = STORAGE_KEYS.myPlace

/** Kept in memory too, for browsers where storage is unavailable. */
let remembered: string | null = null
const listeners = new Set<() => void>()

export const myPlaceService = {
  get(): string | null {
    try {
      return localStorage.getItem(MY_PLACE_KEY)
    } catch {
      return remembered
    }
  },

  set(slug: string | null) {
    remembered = slug
    try {
      if (slug) localStorage.setItem(MY_PLACE_KEY, slug)
      else localStorage.removeItem(MY_PLACE_KEY)
    } catch {
      // Without storage, the choice lasts for this page load.
    }
    for (const listener of listeners) listener()
  },

  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
