import { deviceStore } from "./device-store"
import { STORAGE_KEYS } from "./storage-keys"

export const RECENTLY_VIEWED_KEY = STORAGE_KEYS.recentlyViewed
const KEPT = 6

const store = deviceStore<string[]>(RECENTLY_VIEWED_KEY, [], (v): v is string[] => Array.isArray(v) && v.every((id) => typeof id === "string"))

/** Listings opened on this device, newest first. */
export const recentlyViewedService = {
  get: store.get,
  subscribe: store.subscribe,

  record(listingId: string) {
    const current = store.get()
    if (current[0] !== listingId) store.set([listingId, ...current.filter((id) => id !== listingId)].slice(0, KEPT))
  },

  clear() {
    store.set([])
  },
}
