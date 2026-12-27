import type {
  AmenityId,
  Coordinates,
  FloodFacts,
  GenderPolicy,
  HouseRules,
  ListingPhoto,
  ListingStatus,
  Property,
  PropertyType,
  RentalTerms,
  RentalUnit,
  RoomArrangement,
  UnitStatus,
  VerificationStatus,
} from "@/types"
import { daysAgo, daysFromNow } from "./time"

/** What each stock photo shows. None of them is of the listing it stands in for, so the text never says so. */
const SAMPLE_PHOTOS = {
  "bed-01": "bedroom with a large bed and orange stools",
  "bed-02": "white bedroom with a window",
  "bed-03": "bedroom with a grey headboard and a wide window",
  "bed-04": "white dresser and round mirror beside a bed",
  "bed-05": "bed with blue pillows beside a small lamp",
  "bed-06": "white bedroom with two bedside lamps",
  "bed-07": "plain room with a small sofa and drawers",
  "exterior-01": "brick apartment building with balconies",
  "exterior-02": "dark apartment building seen from below",
  "exterior-03": "modern building with tall windows",
  "exterior-04": "apartment building with rows of balconies",
  "exterior-05": "row of townhouses with garages",
  "hall-01": "wooden staircase with a metal railing",
  "kitchen-01": "kitchen with a counter and two stools",
  "living-01": "small living and dining room with a red chair",
  "living-02": "living room with plants and a grey sofa",
  "living-03": "wide living room with large windows",
  "living-04": "sofa under a painting, between two windows",
  "living-05": "living room with a desk chair and a TV",
  "living-06": "open living room with a leather sofa",
  "living-07": "living room with shelves and a dining table",
  "living-08": "dining table with green chairs",
  "living-09": "grey sofa and a round wooden table",
  "living-10": "sunny living room with framed pictures",
  "living-11": "wall shelves and a TV in a living room",
  "living-12": "living room with wooden beams and a fireplace",
  "living-13": "large living room with built-in shelves",
  "room-01": "room with a yellow armchair",
} as const

export type SamplePhotoKey = keyof typeof SAMPLE_PHOTOS

const samplePhoto = (key: SamplePhotoKey): ListingPhoto => ({
  id: key,
  src: `/photos/${key}.webp`,
  alt: `Sample photo: ${SAMPLE_PHOTOS[key]}`,
  sample: key.startsWith("exterior") ? "building" : "room",
})

interface UnitOptions {
  cr?: boolean
  aircon?: boolean
  furnished?: boolean
  sqm?: number
  status?: UnitStatus
  /** Days until the unit frees up; defaults to available now. */
  availableIn?: number
}

/** [name, arrangement, per-bed?, rent, capacity, occupiedBeds, options] */
export type UnitSeed = [string, RoomArrangement, boolean, number, number, number, UnitOptions?]

export interface PropertySeed {
  id: string
  landlordId: string
  name: string
  type: PropertyType
  municipalityId: string
  barangay: string
  street?: string
  zipCode: string
  coordinates: Coordinates
  tagline: string
  description: string
  /** The first one is the cover, which no other listing may use. */
  photoKeys: SamplePhotoKey[]
  amenities: AmenityId[]
  gender: GenderPolicy
  rules?: Partial<HouseRules>
  /** [advance months, deposit months, minimum stay months, utilities included?, utilities note] */
  terms: [number, number, number, boolean, string]
  flood?: FloodFacts
  units: UnitSeed[]
  status?: ListingStatus
  propertyVerification?: VerificationStatus
  updatedDaysAgo: number
  createdDaysAgo?: number
  /** For places waiting for review, if it isn't when they were last edited. */
  submittedDaysAgo?: number
  confirmedDaysAgo?: number
  views: number
}

/** No curfew here: a place that hasn't stated one is "not stated", never "no curfew". */
const DEFAULT_RULES: HouseRules = {
  visitors: "daytime-only",
  pets: false,
  smoking: false,
  cooking: true,
  notes: [],
}

export function buildProperty(seed: PropertySeed): Property {
  const [advanceMonths, depositMonths, minimumStayMonths, utilitiesIncluded, utilitiesNote] = seed.terms
  const terms: RentalTerms = { advanceMonths, depositMonths, minimumStayMonths, utilitiesIncluded, utilitiesNote }

  const units: RentalUnit[] = seed.units.map(([name, arrangement, perBed, rent, capacity, occupied, opts = {}], i) => {
    const full = occupied >= capacity
    const status: UnitStatus = opts.status ?? (full && !opts.availableIn ? "occupied" : "available")
    return {
      id: `${seed.id}-u${i + 1}`,
      propertyId: seed.id,
      name,
      arrangement,
      pricing: perBed ? "per-bed" : "per-unit",
      monthlyRent: rent,
      capacity,
      occupiedBeds: occupied,
      floorAreaSqm: opts.sqm,
      privateCr: opts.cr ?? seed.amenities.includes("private-cr"),
      aircon: opts.aircon ?? seed.amenities.includes("aircon"),
      furnished: opts.furnished ?? seed.amenities.includes("furnished"),
      status,
      availableFrom: opts.availableIn ? daysFromNow(opts.availableIn) : daysFromNow(0),
    }
  })

  return {
    id: seed.id,
    landlordId: seed.landlordId,
    name: seed.name,
    type: seed.type,
    tagline: seed.tagline,
    description: seed.description,
    address: {
      street: seed.street,
      barangay: seed.barangay,
      municipalityId: seed.municipalityId,
      province: "Pangasinan",
      zipCode: seed.zipCode,
    },
    coordinates: seed.coordinates,
    photos: seed.photoKeys.map(samplePhoto),
    amenities: seed.amenities,
    genderPolicy: seed.gender,
    rules: { ...DEFAULT_RULES, ...seed.rules, pets: seed.amenities.includes("pets") },
    terms,
    flood: seed.flood,
    units,
    status: seed.status ?? "active",
    propertyVerification: seed.propertyVerification ?? "verified",
    createdAt: daysAgo(seed.createdDaysAgo ?? seed.updatedDaysAgo + 120),
    updatedAt: daysAgo(seed.updatedDaysAgo),
    submittedAt: seed.status === "pending-review" ? daysAgo(seed.submittedDaysAgo ?? seed.updatedDaysAgo) : undefined,
    availabilityConfirmedAt: daysAgo(seed.confirmedDaysAgo ?? seed.updatedDaysAgo),
    views: seed.views,
  }
}
