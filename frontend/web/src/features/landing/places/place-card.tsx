import { BadgeCheck, CalendarOff } from "lucide-react"
import { Link } from "react-router"
import { Photo } from "@/components/common/photo"
import { PATHS } from "@/constants/app"
import { GENDER_POLICIES } from "@/constants/listing"
import { CoverLabel, ListingThumb } from "@/features/listings/listing-cover"
import { locationLabel } from "@/features/listings/listing-utils"
import { SamplePhotoLabel } from "@/features/listings/sample-photo-label"
import { isAvailabilityStale } from "@/lib/availability"
import { coverPhoto } from "@/lib/cover"
import type { Fit } from "@/lib/fit"
import { formatDate } from "@/lib/format"
import type { Listing } from "@/types"
import { Peso } from "../peso"
import { CardGallery } from "./card-gallery"
import { FitNotes } from "./fit-notes"
import { Price } from "./price"
import { SaveHeart } from "./save-heart"

/** How much room a place gets: the best fit, another that fits, or one that doesn't. */
export type CardSize = "best" | "fits" | "rest"

const SIZES: Record<"best" | "fits", string> = {
  best: "(min-width: 861px) 62vw, 100vw",
  fits: "(min-width: 1740px) 24vw, (min-width: 1181px) 31vw, 47vw",
}

const curfew = ({ rules }: Listing) => (rules.curfew === undefined ? "Not stated" : (rules.curfew ?? "None"))

function Facts({ fit, all }: { fit: Fit; all: boolean }) {
  const { listing, moveIn } = fit
  const { open, total } = listing.slots
  const stale = isAvailabilityStale(listing.availabilityConfirmedAt)
  return (
    <dl className="l-facts">
      <div>
        <dt>Est. move-in</dt>
        <dd>
          <Peso amount={moveIn} />
        </dd>
      </div>
      <div>
        <dt>Open now</dt>
        <dd>
          {open} of {total}
        </dd>
      </div>
      <div>
        <dt>Who can stay</dt>
        <dd>{GENDER_POLICIES[listing.genderPolicy]}</dd>
      </div>
      {all && (
        <>
          <div>
            <dt>Curfew</dt>
            <dd>{curfew(listing)}</dd>
          </div>
          {listing.isVerified && (
            <div>
              <dt>Landlord and documents</dt>
              <dd className="l-inline">
                <BadgeCheck aria-hidden="true" />
                Verified
              </dd>
            </div>
          )}
          {stale && (
            <div>
              <dt>Last confirmed</dt>
              <dd>{formatDate(listing.availabilityConfirmedAt, "MMM d")}</dd>
            </div>
          )}
        </>
      )}
    </dl>
  )
}

/** Two more photos beside the best fit, on windows with room for them. */
function MorePhotos({ listing }: { listing: Listing }) {
  const photos = listing.photos.filter((photo) => photo !== coverPhoto(listing)).slice(0, 2)
  if (!photos.length) return null
  return (
    <div className="l-more-photos">
      {photos.map((photo) => (
        <div key={photo.id}>
          <Photo src={photo.src} alt={photo.alt} sizes="22vw" className="size-full" />
          <SamplePhotoLabel photo={photo} className="l-card-label" />
        </div>
      ))}
    </div>
  )
}

/** One place. The same element whatever its size, so it can grow and shrink as the answers change. */
export function PlaceCard({ fit, size, tag, people }: { fit: Fit; size: CardSize; /** Why it comes first, on the best fit only. */ tag?: string; people: number }) {
  const { listing } = fit
  const title = `place-${listing.id}`
  const Heading = size === "rest" ? "h4" : "h3"
  const stale = isAvailabilityStale(listing.availabilityConfirmedAt)

  return (
    <article className="l-card group" data-size={size} data-flip-id={listing.id} aria-labelledby={title}>
      {size === "rest" ? (
        <div className="l-card-picture @container">
          <ListingThumb listing={listing} className="size-full" />
          <CoverLabel listing={listing} className="l-card-label" />
        </div>
      ) : (
        <>
          <CardGallery listing={listing} sizes={SIZES[size]} />
          <SaveHeart listingId={listing.id} name={listing.name} />
        </>
      )}
      <div className="l-card-text">
        {tag && <p className="l-tag">{tag}</p>}
        <Heading id={title} className="l-card-name">
          <Link to={PATHS.listing(listing.id)} viewTransition>
            {listing.name}
          </Link>
        </Heading>
        <p className="l-area">
          {listing.address.barangay}, {locationLabel(listing)}
        </p>
        <Price fit={fit} people={people} />
        {size !== "rest" && <Facts fit={fit} all={size === "best"} />}
        <FitNotes fit={fit} most={size === "rest" ? 2 : undefined} />
        {size === "fits" && (listing.isVerified || stale) && (
          <p className="l-quiet">
            {listing.isVerified && (
              <span className="l-inline">
                <BadgeCheck aria-hidden="true" />
                Verified
              </span>
            )}
            {stale && (
              <span className="l-inline">
                <CalendarOff aria-hidden="true" />
                Last confirmed {formatDate(listing.availabilityConfirmedAt, "MMM d")}
              </span>
            )}
          </p>
        )}
        {/* The whole card is the link. This only shows where it leads. */}
        {size === "best" && (
          <span className="l-button l-card-go" aria-hidden="true">
            See this place
          </span>
        )}
      </div>
      {size === "best" && <MorePhotos listing={listing} />}
    </article>
  )
}
