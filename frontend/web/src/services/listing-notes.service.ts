import { deviceStore } from "./device-store"
import { STORAGE_KEYS } from "./storage-keys"

export const LISTING_NOTES_KEY = STORAGE_KEYS.listingNotes
export const LISTING_NOTE_MAX = 500

type Notes = Record<string, string>

const store = deviceStore<Notes>(
  LISTING_NOTES_KEY,
  {},
  (v): v is Notes => typeof v === "object" && v !== null && !Array.isArray(v) && Object.values(v).every((note) => typeof note === "string"),
)

/** A renter's own notes about listings. They stay on this device, so no landlord or admin can read them here. */
export const listingNotesService = {
  get: store.get,
  subscribe: store.subscribe,

  /** Saving an empty note removes it. */
  save(listingId: string, text: string) {
    const { [listingId]: _old, ...others } = store.get()
    const note = text.trim().slice(0, LISTING_NOTE_MAX)
    store.set(note ? { ...others, [listingId]: note } : others)
  },
}
