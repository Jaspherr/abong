import type { ListingPhoto, ListingStatus } from "@/types"

interface PhotoOwner {
  id: string
  landlordId: string
  name: string
  status: ListingStatus
  photos: ListingPhoto[]
}

export interface PhotoUse {
  /** The photo's place in the listing, counted from 1. */
  photo: number
  /** Every other listing that has the same picture. */
  listings: { id: string; name: string; status: ListingStatus; sameLandlord: boolean }[]
}

/** Photos of a listing that other listings have too. Only the same file counts: a cropped or edited copy isn't found. */
export function photoUses(listing: Pick<PhotoOwner, "id" | "landlordId" | "photos">, all: PhotoOwner[]): PhotoUse[] {
  return listing.photos.flatMap(({ src }, index) => {
    const listings = all
      .filter((other) => other.id !== listing.id && other.photos.some((photo) => photo.src === src))
      .map((other) => ({ id: other.id, name: other.name, status: other.status, sameLandlord: other.landlordId === listing.landlordId }))
    return listings.length ? [{ photo: index + 1, listings }] : []
  })
}
