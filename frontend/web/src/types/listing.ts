import type { Address, Coordinates, University } from "./location"
import type { LandlordProfile, ResponseStats, VerificationStatus } from "./user"

export type PropertyType =
  | "boarding-house"
  | "room"
  | "bedspace"
  | "apartment"
  | "studio"
  | "condominium"
  | "house"
  | "dormitory"

export type GenderPolicy = "male" | "female" | "co-ed"

export type RoomArrangement = "private" | "shared"

export type AmenityId =
  | "wifi"
  | "aircon"
  | "parking"
  | "private-cr"
  | "kitchen"
  | "laundry"
  | "pets"
  | "furnished"
  | "utilities-included"
  | "cctv"
  | "study-area"
  | "water-heater"
  | "refrigerator"
  | "gated"

export type ListingStatus =
  | "draft"
  | "pending-review"
  | "active"
  | "rejected"
  | "suspended"
  | "archived"

export type UnitStatus = "available" | "occupied" | "reserved" | "maintenance"

/** Rent can be charged for the whole unit or per occupant (bedspace). */
export type PricingBasis = "per-unit" | "per-bed"

export interface ListingPhoto {
  id: string
  src: string
  alt: string
  /** What a demo stock photo shows. It is never the listing itself. Photos a landlord adds don't have it. */
  sample?: "building" | "room"
}

export interface RentalUnit {
  id: string
  propertyId: string
  name: string
  arrangement: RoomArrangement
  pricing: PricingBasis
  monthlyRent: number
  /** Number of beds/occupants the unit accommodates. */
  capacity: number
  occupiedBeds: number
  floorAreaSqm?: number
  privateCr: boolean
  aircon: boolean
  furnished: boolean
  status: UnitStatus
  availableFrom: string
}

export type VisitorPolicy = "allowed" | "daytime-only" | "not-allowed"

export interface HouseRules {
  /** e.g. "10:00 PM". Null means the landlord said there's none; undefined means they haven't said. */
  curfew?: string | null
  visitors: VisitorPolicy
  pets: boolean
  smoking: boolean
  cooking: boolean
  notes: string[]
}

export interface RentalTerms {
  advanceMonths: number
  depositMonths: number
  minimumStayMonths: number
  utilitiesIncluded: boolean
  utilitiesNote: string
}

/** How high the water gets on the street outside, as the landlord tells it. */
export type StreetFlooding = "never" | "ankle" | "knee"

export type FloorLevel = "ground" | "upper" | "both"

/** What the landlord says about flooding. A missing answer means they haven't said, never that it's dry. */
export interface FloodFacts {
  street?: StreetFlooding
  floor?: FloorLevel
}

export interface Property {
  id: string
  landlordId: string
  name: string
  type: PropertyType
  tagline: string
  description: string
  address: Address
  coordinates: Coordinates
  photos: ListingPhoto[]
  amenities: AmenityId[]
  genderPolicy: GenderPolicy
  rules: HouseRules
  terms: RentalTerms
  flood?: FloodFacts
  units: RentalUnit[]
  status: ListingStatus
  propertyVerification: VerificationStatus
  createdAt: string
  updatedAt: string
  /** When it last joined the review queue. Later edits don't move it, so the wait stays true. */
  submittedAt?: string
  /** The reviewer's latest note to the landlord; cleared on approval and on resubmission. */
  moderationNote?: string
  availabilityConfirmedAt: string
  views: number
}

/** A slot is one bed in a per-person room, or one whole unit. */
export interface SlotCounts {
  /** Free to move into today. */
  open: number
  /** Free from a later date. */
  soon: number
  taken: number
  total: number
}

export interface DistanceInfo {
  university: University
  distanceKm: number
  /** Estimated from straight-line distance — not routed travel time. */
  walkMinutes: number
}

/**
 * Public-facing projection of a property used by discovery screens. `address.street` and the exact
 * `coordinates` are only there when `exactLocation` is true.
 */
export interface Listing extends Property {
  /** False for most viewers: the street is left out and the point is only roughly right. */
  exactLocation: boolean
  priceFrom: number
  priceTo: number
  pricingBasis: PricingBasis
  arrangements: RoomArrangement[]
  slots: SlotCounts
  isVerified: boolean
  landlord: Pick<LandlordProfile, "id" | "userId" | "displayName" | "verifications" | "memberSince"> & {
    response: ResponseStats
  }
  nearestUniversity?: DistanceInfo
  /** From the place being searched around, or else the renter's own campus or workplace. Missing when they chose neither. */
  anchorDistance?: { label: string; distanceKm: number; walkMinutes: number }
}

export type SortKey = "recommended" | "price-asc" | "price-desc" | "move-in" | "newest" | "distance"

/** "late" is 10 PM or later. */
export type CurfewFilter = "none" | "late"

/** "ankle" also takes streets that never flood. */
export type FloodFilter = Exclude<StreetFlooding, "knee">

export interface SearchFilters {
  q?: string
  location?: string
  /** Slug of a barangay in `location`. */
  barangay?: string
  near?: string
  types?: PropertyType[]
  priceMin?: number
  priceMax?: number
  arrangement?: RoomArrangement
  gender?: GenderPolicy
  amenities?: AmenityId[]
  /** Renter accepts listings whose minimum stay is at most this many months. */
  maxMinStay?: number
  curfew?: CurfewFilter
  visitors?: Extract<VisitorPolicy, "allowed">
  flood?: FloodFilter
  /** Has a room above the ground floor. */
  upstairs?: boolean
  availableNow?: boolean
  verifiedOnly?: boolean
  sort?: SortKey
}

export interface SearchResult {
  listings: Listing[]
  total: number
  anchor?: { label: string; coordinates: Coordinates }
}

export interface SavedSearch {
  id: string
  name: string
  filters: SearchFilters
  createdAt: string
  alerts: boolean
}
