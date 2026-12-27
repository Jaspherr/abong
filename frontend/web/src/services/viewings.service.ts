import { hasViewingPassed } from "@/lib/viewing-stage"
import type { Listing, User, ViewingRequest, ViewingSide, ViewingStatus } from "@/types"
import { toListing } from "./listings.service"
import { db, nextId } from "./mock/db"
import { ServiceError, notFound, respond } from "./mock/latency"

export interface ViewingWithContext extends ViewingRequest {
  listing: Pick<Listing, "id" | "name" | "photos" | "address" | "type">
  unitName?: string
  renter: Pick<User, "id" | "name" | "phone">
  landlordName: string
}

function hydrate(v: ViewingRequest): ViewingWithContext {
  const property = db.properties.find((p) => p.id === v.listingId) ?? notFound("Listing")
  const listing = toListing(property)
  const renter = db.users.find((u) => u.id === v.renterId) ?? notFound("Renter")
  const landlord = db.landlordProfiles.find((l) => l.id === v.landlordId)
  return {
    ...v,
    listing: { id: listing.id, name: listing.name, photos: listing.photos.slice(0, 1), address: listing.address, type: listing.type },
    unitName: property.units.find((u) => u.id === v.unitId)?.name,
    renter: { id: renter.id, name: renter.name, phone: renter.phone },
    landlordName: landlord?.displayName ?? "Landlord",
  }
}

const bySchedule = (a: ViewingRequest, b: ViewingRequest) =>
  `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)

export const viewingsService = {
  listForRenter(renterId: string): Promise<ViewingWithContext[]> {
    return respond(() => db.viewings.filter((v) => v.renterId === renterId).sort(bySchedule).map(hydrate))
  },

  listForLandlord(landlordId: string): Promise<ViewingWithContext[]> {
    return respond(() => db.viewings.filter((v) => v.landlordId === landlordId).sort(bySchedule).map(hydrate))
  },

  request(input: { listingId: string; unitId?: string; renterId: string; date: string; time: string; message?: string }) {
    return respond(() => {
      const property = db.properties.find((p) => p.id === input.listingId) ?? notFound("Listing")
      const now = new Date().toISOString()
      const viewing: ViewingRequest = {
        id: nextId("v"),
        ...input,
        landlordId: property.landlordId,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      }
      db.viewings.push(viewing)
      return hydrate(viewing)
    }, 500)
  },

  setStatus(id: string, status: ViewingStatus, landlordNote?: string) {
    return respond(() => {
      const viewing = db.viewings.find((v) => v.id === id) ?? notFound("Viewing request")
      if (status === "confirmed" && hasViewingPassed(viewing)) {
        throw new ServiceError("invalid", "That time has passed. Suggest a new time instead.")
      }
      viewing.status = status
      if (landlordNote !== undefined) viewing.landlordNote = landlordNote
      viewing.updatedAt = new Date().toISOString()
      return hydrate(viewing)
    })
  },

  /** A landlord's new time stands as confirmed. A renter's goes back to the landlord to answer. */
  reschedule(id: string, { date, time, by, note }: { date: string; time: string; by: ViewingSide; note?: string }) {
    return respond(() => {
      const viewing = db.viewings.find((v) => v.id === id) ?? notFound("Viewing request")
      if (hasViewingPassed({ date, time })) throw new ServiceError("invalid", "Choose a time that hasn't passed.")
      Object.assign(viewing, {
        date,
        time,
        status: by === "landlord" ? "confirmed" : "pending",
        outcome: undefined,
        updatedAt: new Date().toISOString(),
      })
      if (note && by === "landlord") viewing.landlordNote = note
      return hydrate(viewing)
    })
  },

  /**
   * Whether a confirmed viewing took place, from one side, after its time. Only the landlord's
   * "it happened" completes it: that is what lets the renter review it, so a renter can't open
   * their own review.
   */
  recordOutcome(id: string, side: ViewingSide, outcome: "happened" | "missed") {
    return respond(() => {
      const viewing = db.viewings.find((v) => v.id === id) ?? notFound("Viewing request")
      if (viewing.status !== "confirmed" || !hasViewingPassed(viewing)) {
        throw new ServiceError("invalid", "Only a confirmed viewing that has passed can be answered.")
      }
      if (side === "landlord" && outcome === "happened") viewing.status = "completed"
      else viewing.outcome = { ...viewing.outcome, [side]: outcome }
      viewing.updatedAt = new Date().toISOString()
      return hydrate(viewing)
    })
  },
}
