import { useMemo, useRef } from "react"
import { Link } from "react-router"
import { PATHS } from "@/constants/app"
import { CoverLabel, ListingCover } from "@/features/listings/listing-cover"
import { unitStatus } from "@/features/listings/listing-utils"
import { bedStates } from "@/lib/availability"
import { pluralize } from "@/lib/format"
import type { Listing, RentalUnit } from "@/types"
import { useResults } from "../needs-context"
import { Peso } from "../peso"
import { priceUnit } from "../places/price-unit"
import { useHas3D, useSpot, type HouseRoom } from "../scene-board"
import "./inside.css"

/** The listing's own page has the rest. */
const MOST_ROOMS = 6

/** One mark for each bed: yellow is free today, an outline opens later, grey is taken. The words beside it say the same. */
function Beds({ unit }: { unit: RentalUnit }) {
  return (
    <span className="l-beds" aria-hidden="true">
      {bedStates(unit).map((state, index) => (
        <i key={index} data-bed={state} />
      ))}
    </span>
  )
}

function Room({ unit }: { unit: RentalUnit }) {
  return (
    <>
      <span>
        <b>{unit.name}</b>
        <small>
          <Peso amount={unit.monthlyRent} /> {priceUnit(unit.pricing === "per-bed" ? "bed" : "unit", 1)}
        </small>
      </span>
      <span className="l-room-state">
        <Beds unit={unit} />
        {unitStatus(unit).text}
      </span>
    </>
  )
}

const title = ({ name }: Listing) => (
  <h2 id="inside-title" className="l-h2">
    Inside {name}
  </h2>
)

/** The house put up from its list of rooms, with a key on every free bed. It's drawn by scene/inside-view.ts. */
function CutOpen({ listing }: { listing: Listing }) {
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const { units, slots } = listing
  const rooms = useMemo<HouseRoom[]>(
    () => units.slice(0, MOST_ROOMS).map((unit) => ({ id: unit.id, perBed: unit.pricing === "per-bed", sleeps: unit.capacity, beds: bedStates(unit) })),
    [units],
  )
  useSpot(
    "house",
    () => section.current && canvas.current && list.current && { section: section.current, canvas: canvas.current, list: list.current, listing: listing.id, rooms },
  )
  const more = units.length - MOST_ROOMS

  return (
    <section ref={section} id="inside" className="l-cut-open" aria-labelledby="inside-title">
      <div className="l-cut-open-stage">
        <div className="l-cut-open-text">
          {title(listing)}
          <p className="l-intro">
            {slots.open} of {slots.total} open right now. {slots.open > 0 && "Yellow is free, and each has a key."}
          </p>
          <ul ref={list} className="l-rooms">
            {units.slice(0, MOST_ROOMS).map((unit) => (
              <li key={unit.id}>
                <Link to={`${PATHS.listing(listing.id)}#units`}>
                  <Room unit={unit} />
                </Link>
              </li>
            ))}
          </ul>
          <Link to={PATHS.listing(listing.id)} className="l-button">
            See this place
          </Link>
          <p className="l-drawn-from">
            Drawn from the room list. It isn't the real floor plan.{more > 0 && ` ${pluralize(more, "more room")} on its page ${more === 1 ? "isn't" : "aren't"} drawn.`}
          </p>
        </div>
        <canvas ref={canvas} className="l-model" aria-hidden="true" />
      </div>
    </section>
  )
}

/** The rooms as a list beside the place's picture. */
function InPictures({ listing }: { listing: Listing }) {
  const { open, total } = listing.slots
  const more = listing.units.length - MOST_ROOMS
  return (
    <section id="inside" className="l-section l-inside" aria-labelledby="inside-title">
      <div>
        {title(listing)}
        <p className="l-intro">
          {open} of {total} open right now. Yellow is free.
        </p>
        <ul className="l-rooms">
          {listing.units.slice(0, MOST_ROOMS).map((unit) => (
            <li key={unit.id}>
              <Room unit={unit} />
            </li>
          ))}
        </ul>
        {more > 0 && <p className="mt-3 text-muted-foreground">And {pluralize(more, "more room")} on its page.</p>}
        <Link to={PATHS.listing(listing.id)} className="l-button mt-4">
          See this place
        </Link>
      </div>
      <div className="l-inside-picture @container">
        <ListingCover listing={listing} alt={listing.name} sizes="(min-width: 861px) 64vw, 100vw" className="size-full" />
        <CoverLabel listing={listing} className="absolute bottom-3 left-3" />
      </div>
    </section>
  )
}

/** The rooms of the best fit. Left out when nothing at all is open. */
export function Inside() {
  const { best } = useResults()
  const has3D = useHas3D()
  if (!best) return null
  return has3D ? <CutOpen listing={best.listing} /> : <InPictures listing={best.listing} />
}
