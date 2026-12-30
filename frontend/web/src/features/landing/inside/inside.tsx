import { Link } from "react-router"
import { PATHS } from "@/constants/app"
import { CoverLabel, ListingCover } from "@/features/listings/listing-cover"
import { unitStatus } from "@/features/listings/listing-utils"
import { bedStates } from "@/lib/availability"
import { pluralize } from "@/lib/format"
import type { RentalUnit } from "@/types"
import { useResults } from "../needs-context"
import { Peso } from "../peso"
import { priceUnit } from "../places/price-unit"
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

/** The rooms of the best fit. Left out when nothing at all is open. */
export function Inside() {
  const { best } = useResults()
  if (!best) return null
  const { listing } = best
  const { open, total } = listing.slots
  const more = listing.units.length - MOST_ROOMS

  return (
    <section id="inside" className="l-section l-inside" aria-labelledby="inside-title">
      <div>
        <h2 id="inside-title" className="l-h2">
          Inside {listing.name}
        </h2>
        <p className="l-intro">
          {open} of {total} open right now. Yellow is free.
        </p>
        <ul className="l-rooms">
          {listing.units.slice(0, MOST_ROOMS).map((unit) => (
            <li key={unit.id}>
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
