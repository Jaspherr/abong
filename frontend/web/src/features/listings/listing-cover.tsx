import { LineHouse } from "@/components/common/line-house"
import { Photo } from "@/components/common/photo"
import { slotCounts } from "@/lib/availability"
import { coverPhoto } from "@/lib/cover"
import { cn } from "@/lib/utils"
import type { Property } from "@/types"
import { SamplePhotoLabel } from "./sample-photo-label"
import { TypeDrawing } from "./type-drawings"
import { useCoverTransition } from "./use-cover-transition"

/** `units` is left out where only a listing's name and photo are known; its windows then stay dark. */
type Covered = Pick<Property, "photos" | "type"> & Partial<Pick<Property, "units" | "status">>

/** A listing that isn't live has nothing a renter can take, so its windows stay dark too. */
const openIn = ({ units, status = "active" }: Covered) => (units && status === "active" ? slotCounts(units).open : 0)

/** A listing's cover: its photo, or a drawing of its type with a lit window for each open slot. */
export function ListingCover({
  listing,
  alt,
  priority,
  sizes,
  hoverZoom,
  travels,
  drawingClassName,
  className,
}: {
  listing: Covered & Pick<Property, "id">
  /** Empty when the listing's name is right beside it. */
  alt: string
  priority?: boolean
  sizes?: string
  hoverZoom?: boolean
  /** Carries the cover between a card and the listing's page. The link needs `viewTransition`. */
  travels?: boolean
  /** Where the drawing sits, when something is laid over the cover. */
  drawingClassName?: string
  className?: string
}) {
  const photo = coverPhoto(listing)
  const transition = useCoverTransition(listing.id)
  const style = travels ? transition : undefined
  if (photo) return <Photo src={photo.src} alt={alt && photo.alt} priority={priority} sizes={sizes} hoverZoom={hoverZoom} frameStyle={style} className={className} />

  return (
    <div style={style} className={cn("relative overflow-hidden bg-primary text-primary-foreground", className)} role={alt ? "img" : undefined} aria-label={alt ? `Drawing, not a photo: ${alt}` : undefined}>
      <TypeDrawing
        type={listing.type}
        open={openIn(listing)}
        className={cn(
          "absolute inset-0 m-auto h-full w-[82%]",
          hoverZoom && "transition-[scale,translate] duration-400 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:scale-[1.03]",
          drawingClassName,
        )}
      />
    </div>
  )
}

/** A cover too small for a detailed drawing: the photo, or a plain house. */
export function ListingThumb({ listing, className }: { listing: Covered; className?: string }) {
  const photo = coverPhoto(listing)
  if (photo) return <Photo src={photo.src} alt="" className={className} />
  return (
    <div className={cn("grid place-items-center overflow-hidden bg-primary text-primary-foreground", className)}>
      <LineHouse lit={openIn(listing) > 0} className="w-3/5" />
    </div>
  )
}

/** Says what a cover is when it isn't a photo of the place itself. Shorter on a narrow card, where it sits beside the price. */
export function CoverLabel({ listing, className }: { listing: Pick<Property, "photos">; className?: string }) {
  const photo = coverPhoto(listing)
  if (photo) return <SamplePhotoLabel photo={photo} className={className} />
  return (
    <span className={cn("pointer-events-none shrink-0 rounded-sm bg-ink/80 px-1.5 py-0.5 text-caption font-medium text-white", className)}>
      Drawing<span className="@max-[22rem]:sr-only">, not a photo</span>
    </span>
  )
}
