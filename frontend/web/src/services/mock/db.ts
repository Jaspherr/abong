import { favorites, inquiries, notifications, viewings } from "@/data/engagement"
import { landmarks, municipalities, otherTowns, universities } from "@/data/locations"
import { activity, reports, verificationRequests } from "@/data/moderation"
import { properties } from "@/data/properties"
import { rentals, reviewReports, reviews } from "@/data/rentals"
import { landlordProfiles, renterProfiles, users } from "@/data/users"
import type { AuditEntry, ProfilePhoto } from "@/types"
import { STORAGE_KEYS } from "../storage-keys"
import { shiftDates, staleDemoDays } from "./demo-dates"

/**
 * In-memory stand-in for the future backend. Services read and mutate this
 * object; nothing outside /services should import it.
 *
 * Mutable collections are snapshotted to localStorage so demo changes
 * (inquiries sent, listings approved…) survive reloads. Bump the version when
 * the seed data shape changes.
 */
const OLD_STORE_KEYS = ["abong:demo-db:v1", "abong:demo-db:v2", "abong:demo-db:v3"]
const STORE_KEY = STORAGE_KEYS.demoDb

function seed() {
  return structuredClone({
    properties,
    users,
    renterProfiles,
    landlordProfiles,
    favorites,
    inquiries,
    viewings,
    notifications,
    reports,
    verificationRequests,
    activity,
    // Starts empty: the log holds only decisions actually made in this demo.
    auditLog: [] as AuditEntry[],
    // Starts empty: demo accounts never use photos of real people.
    profilePhotos: [] as ProfilePhoto[],
    rentals,
    reviews,
    reviewReports,
  })
}

type MutableStore = ReturnType<typeof seed>

function load(): MutableStore {
  const fresh = seed()
  try {
    for (const key of OLD_STORE_KEYS) localStorage.removeItem(key)
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return fresh
    const saved = JSON.parse(raw) as Partial<MutableStore>
    // A listing's creation date never changes, so the gap between the two copies is the demo's age.
    const [sample] = fresh.properties
    const days = staleDemoDays(saved.properties?.find((p) => p.id === sample.id)?.createdAt, sample.createdAt)
    return { ...fresh, ...(days ? shiftDates(saved, days) : saved) }
  } catch {
    return fresh
  }
}

export const db = {
  // Reference data ships with the client and is never mutated.
  municipalities,
  universities,
  landmarks,
  otherTowns,
  ...load(),
}

let saveTimer: number | undefined
let savePending = false
let resetting = false

function save() {
  savePending = false
  if (resetting) return
  const { municipalities: _m, universities: _u, landmarks: _l, otherTowns: _o, ...mutable } = db
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(mutable))
  } catch {
    // Storage full or unavailable: changes simply last for this page load.
  }
}

/** Debounced snapshot of the mutable collections. */
export function scheduleSave() {
  savePending = true
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(save, 150)
}

// Leaving the page inside the debounce window would otherwise lose the latest change.
window.addEventListener("pagehide", () => {
  if (savePending) save()
})

/** Restores the original demo dataset. */
export function resetDemoData() {
  // The reload that follows must not write the old data back.
  resetting = true
  try {
    localStorage.removeItem(STORE_KEY)
    localStorage.removeItem(STORAGE_KEYS.savedSearches)
    localStorage.removeItem(STORAGE_KEYS.myPlace)
    localStorage.removeItem(STORAGE_KEYS.recentlyViewed)
    localStorage.removeItem(STORAGE_KEYS.listingNotes)
    localStorage.removeItem(STORAGE_KEYS.needs)
  } catch {
    // Nothing persisted, nothing to clear.
  }
}

let counter = 0
export const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}`
