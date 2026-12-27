import { ChevronLeft, ChevronRight, Grid2x2, X } from "lucide-react"
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react"
import { flushSync } from "react-dom"
import { Photo } from "@/components/common/photo"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { canMorph, morph } from "@/lib/view-transition"
import { coverPhoto } from "@/lib/cover"
import type { Listing, ListingPhoto } from "@/types"
import { CoverLabel, ListingCover } from "./listing-cover"
import { SamplePhotoLabel } from "./sample-photo-label"
import { useCoverTransition } from "./use-cover-transition"

function SlideLabel({ slide, listing, className }: { slide?: ListingPhoto | "drawing"; listing: Listing; className?: string }) {
  if (slide === "drawing") return <CoverLabel listing={listing} className={className} />
  return <SamplePhotoLabel photo={slide} className={className} />
}

function Lightbox({ photos, index, onIndex, open, onOpenChange, opener, title }: {
  photos: ListingPhoto[]
  index: number
  onIndex: (i: number) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where focus goes back to, since the viewer has no trigger of its own. */
  opener: RefObject<HTMLElement | null>
  title: string
}) {
  const go = (delta: number) => onIndex((index + delta + photos.length) % photos.length)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1)
      if (e.key === "ArrowLeft") go(-1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const photo = photos[index]
  // The photo itself arrives from its tile, so the viewer around it doesn't play an entrance too.
  const [morphs] = useState(canMorph)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          opener.current?.focus({ preventScroll: true })
        }}
        showCloseButton={false} className={cn("max-w-[min(64rem,calc(100vw-2rem))] gap-3 border-none bg-ink p-3 text-white sm:max-w-[min(64rem,calc(100vw-2rem))] sm:p-4", morphs && "animate-none!")}>
        <DialogTitle className="sr-only">{title} photos</DialogTitle>
        <DialogDescription className="sr-only">Use the arrow keys to move between photos.</DialogDescription>
        <div className="relative">
          <Photo
            key={photo.id}
            src={photo.src}
            alt={photo.alt}
            frameStyle={morphs ? PHOTO_IN_MOTION : undefined}
            className={cn("aspect-[4/3] rounded-md bg-white/5", !morphs && "animate-in fade-in-0 duration-200")}
          />
          {photos.length > 1 && (
            <>
              <Button size="icon" variant="secondary" onClick={() => go(-1)} className="absolute top-1/2 left-3 size-11 -translate-y-1/2" aria-label="Previous photo">
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button size="icon" variant="secondary" onClick={() => go(1)} className="absolute top-1/2 right-3 size-11 -translate-y-1/2" aria-label="Next photo">
                <ChevronRight aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
        <DialogClose asChild>
          <Button size="icon" aria-label="Close photos" className="absolute top-5 right-5 z-10 size-11 rounded-full bg-ink text-white ring-1 ring-white/50 hover:bg-black sm:top-6 sm:right-6">
            <X aria-hidden="true" />
          </Button>
        </DialogClose>
        <div className="flex items-center justify-between gap-4 px-1 text-sm text-white/80">
          <span>{photo.alt}</span>
          <span className="shrink-0 whitespace-nowrap tabular" aria-live="polite">
            {index + 1} / {photos.length}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  )
}

const PHOTO_IN_MOTION = { viewTransitionName: "gallery-photo", viewTransitionClass: "cover" } as CSSProperties

/** A listing with no photo of its own opens with a drawing, then shows the stock photos that stand in. */
const DRAWN = "drawing"

export function ListingGallery({ listing }: { listing: Listing }) {
  const { photos, name: title } = listing
  const cover = useCoverTransition(listing.id)
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  /** The photo on its way to or from the viewer. Its tile and the viewer take turns holding the name. */
  const [moving, setMoving] = useState<number>()
  const tileStyle = (at: number) => (moving === at && !open ? PHOTO_IN_MOTION : undefined)
  const opener = useRef<HTMLElement>(null)
  const openAt = (i: number) => {
    opener.current = document.activeElement as HTMLElement | null
    // Named first, so the browser sees where the photo starts from.
    flushSync(() => {
      setIndex(i)
      setMoving(i)
    })
    morph(() => setOpen(true))
  }
  const setLightbox = (next: boolean) => {
    if (next) return
    flushSync(() => setMoving(index))
    morph(() => setOpen(false))
  }
  const slides: Array<ListingPhoto | typeof DRAWN> = coverPhoto(listing) ? photos : [DRAWN, ...photos]
  const tiles = slides.slice(0, 5)
  const drawing = (className: string) => <ListingCover listing={listing} alt={title} travels className={className} />

  if (photos.length === 0) {
    return (
      <div className="space-y-2">
        <div className="relative">
          {drawing("h-56 rounded-xl sm:h-72")}
          <CoverLabel listing={listing} className="absolute bottom-3 left-3" />
        </div>
        <p className="text-sm text-muted-foreground">No photos yet. Ask the landlord for some.</p>
      </div>
    )
  }

  return (
    <>
      {/* Mobile: swipeable strip */}
      <div className="relative -mx-4 sm:hidden">
        <div
          ref={scroller}
          onScroll={(e) => setVisible(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="flex snap-x snap-mandatory overflow-x-auto scrollbar-none"
        >
          {slides.map((slide, i) => {
            if (slide === DRAWN) return <div key={DRAWN} className="w-full shrink-0 snap-center">{drawing("aspect-[4/3]")}</div>
            const at = photos.indexOf(slide)
            return (
              <button key={slide.id} type="button" onClick={() => openAt(at)} className="w-full shrink-0 snap-center" aria-label={`Open photo ${at + 1}: ${slide.alt}`}>
                <div style={i === 0 ? cover : undefined}>
                  <Photo src={slide.src} alt={slide.alt} priority={i === 0} sizes="100vw" frameStyle={tileStyle(at)} className="aspect-[4/3]" />
                </div>
              </button>
            )
          })}
        </div>
        <SlideLabel slide={slides[visible]} listing={listing} className="absolute bottom-3 left-3" />
        <span className="absolute right-3 bottom-3 rounded-md bg-ink/75 px-2 py-1 text-xs font-medium text-white tabular backdrop-blur-sm">
          {visible + 1} / {slides.length}
        </span>
      </div>

      {/* Tablet and up: one large lead photo with the rest in a mosaic beside it. */}
      <div
        className={cn(
          "relative hidden h-[min(30rem,50vw)] gap-2 overflow-hidden rounded-xl sm:grid",
          tiles.length >= 4 ? "grid-cols-4 grid-rows-2" : tiles.length === 3 ? "grid-cols-3 grid-rows-2" : "grid-cols-2",
        )}
      >
        {tiles.map((slide, i) => {
          const place = cn(
            "relative overflow-hidden",
            i === 0 && tiles.length >= 3 && "col-span-2 row-span-2",
            // With four tiles the 4×2 grid has one spare cell, so the first side photo fills the top row.
            i === 1 && tiles.length === 4 && "col-span-2",
          )
          if (slide === DRAWN) return <div key={DRAWN} className={place}>{drawing("size-full")}</div>
          const at = photos.indexOf(slide)
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => openAt(at)}
              style={i === 0 ? cover : undefined}
              className={cn("group outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset", place)}
              aria-label={`Open photo ${at + 1}: ${slide.alt}`}
            >
              <Photo src={slide.src} alt={slide.alt} priority={i === 0} sizes="(min-width: 84rem) 42rem, 50vw" frameStyle={tileStyle(at)} className="size-full" hoverZoom imgClassName="group-hover:brightness-95" />
              {i > 0 && <SamplePhotoLabel photo={slide} className="absolute bottom-2 left-2" />}
            </button>
          )
        })}
        <SlideLabel slide={tiles[0]} listing={listing} className="absolute bottom-4 left-4" />
        <Button variant="outline" size="sm" onClick={() => openAt(0)} className="absolute right-4 bottom-4 border-transparent bg-card shadow-raised">
          <Grid2x2 aria-hidden="true" />
          All {photos.length} photos
        </Button>
      </div>

      <Lightbox photos={photos} index={index} onIndex={setIndex} open={open} onOpenChange={setLightbox} opener={opener} title={title} />
    </>
  )
}
