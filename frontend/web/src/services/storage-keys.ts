/**
 * Every key the app keeps in localStorage. Stores take their key from here, so anything saved under
 * the app's old name has already been moved before a store reads it.
 */
export const STORAGE_KEYS = {
  session: "kasya:session",
  demoDb: "kasya:demo-db:v4",
  myPlace: "kasya:my-place",
  recentlyViewed: "kasya:recently-viewed",
  listingNotes: "kasya:listing-notes",
  savedSearches: "kasya:saved-searches",
  needs: "kasya:needs",
} as const

/** Text the app itself wrote into the saved demo. Anything people typed is left as they wrote it. */
const RENAMED_TEXT = [
  ['"carla.ops@abong.example"', '"carla.ops@kasya.example"'],
  ["Abong will look into it and may contact you.", "Kasya will look into it and may contact you."],
  ["Abong kept the stay as recorded.", "Kasya kept the stay as recorded."],
  ["Abong removed the stay from your records.", "Kasya removed the stay from your records."],
] as const

/** The app was called Abong until December 2026. Moves what a returning visitor saved, once, to the new name. */
export function moveRenamedKeys(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
  for (const key of Object.values(STORAGE_KEYS)) {
    const oldKey = key.replace("kasya:", "abong:")
    const saved = storage.getItem(oldKey)
    if (saved === null) continue
    // Taken out first, because the browser may not have room for two copies of the demo.
    storage.removeItem(oldKey)
    if (storage.getItem(key) !== null) continue
    try {
      storage.setItem(key, key === STORAGE_KEYS.demoDb ? RENAMED_TEXT.reduce((text, [from, to]) => text.replaceAll(from, to), saved) : saved)
    } catch {
      storage.setItem(oldKey, saved)
    }
  }
}

try {
  moveRenamedKeys(localStorage)
} catch {
  // Storage is unavailable, so there is nothing to move.
}
