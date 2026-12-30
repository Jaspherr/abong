import { ChevronLeft, ChevronRight } from "lucide-react"
import { useRef, useState } from "react"
import { Link } from "react-router"
import { Photo } from "@/components/common/photo"
import { PATHS } from "@/constants/app"
import { CoverLabel, ListingCover } from "@/features/listings/listing-cover"
import { SamplePhotoLabel } from "@/features/listings/sample-photo-label"
import { coverPhoto } from "@/lib/cover"
import type { Listing } from "@/types"

/** A card stays light: the cover and this many more. The listing's page has the rest. */
const MOST = 4

/**
 * A card's cover, then its other photos. Swiping is the browser's own sideways scroll, and the two
 * buttons move the same strip, so nothing gets in the way of scrolling the page. Pressing the
 * picture opens the listing, like the rest of the card. The card's name is the link that keyboards
 * and screen readers use, so this one stays out of their way.
 */
export function CardGallery({ listing, sizes }: { listing: Listing; sizes: string }) {
  const strip = useRef<HTMLAnchorElement>(null)
  const [shown, setShown] = useState(0)
  // The other photos load once someone shows interest in this card.
  const [near, setNear] = useState(false)

  const cover = coverPhoto(listing)
  const others = listing.photos.filter((photo) => photo !== cover).slice(0, MOST)
  const count = others.length + 1
  const interested = near ? undefined : () => setNear(true)

  const show = (index: number) => {
    if (index < 0 || index >= count) return
    setNear(true)
    const frame = strip.current
    frame?.scrollTo({ left: index * frame.clientWidth, behavior: "smooth" })
  }

  return (
    <div className="l-card-picture @container" onPointerEnter={interested} onTouchStart={interested} onFocus={interested}>
      <Link
        ref={strip}
        to={PATHS.listing(listing.id)}
        viewTransition
        className="l-strip"
        tabIndex={-1}
        aria-hidden="true"
        draggable={false}
        onScroll={({ currentTarget: frame }) => setShown(Math.round(frame.scrollLeft / Math.max(1, frame.clientWidth)))}
      >
        <ListingCover listing={listing} alt="" sizes={sizes} className="l-slide" travels />
        {others.map((photo) => (near ? <Photo key={photo.id} src={photo.src} alt="" sizes={sizes} className="l-slide" /> : <span key={photo.id} className="l-slide bg-muted" />))}
      </Link>
      {shown === 0 ? <CoverLabel listing={listing} className="l-card-label" /> : <SamplePhotoLabel photo={others[shown - 1]} className="l-card-label" />}
      {count > 1 && (
        <>
          <button type="button" className="l-turn l-turn-back" aria-label={`Previous photo of ${listing.name}`} aria-disabled={shown === 0} onClick={() => show(shown - 1)}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <button type="button" className="l-turn l-turn-on" aria-label={`Next photo of ${listing.name}`} aria-disabled={shown === count - 1} onClick={() => show(shown + 1)}>
            <ChevronRight aria-hidden="true" />
          </button>
          <span className="l-dots" aria-hidden="true">
            {Array.from({ length: count }, (_, index) => (
              <i key={index} data-on={index === shown} />
            ))}
          </span>
        </>
      )}
    </div>
  )
}
