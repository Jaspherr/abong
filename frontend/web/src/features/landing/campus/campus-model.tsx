import { useMemo, useRef, type FocusEvent, type ReactNode } from "react"
import { Link } from "react-router"
import { Skeleton } from "@/components/ui/skeleton"
import { PATHS } from "@/constants/app"
import type { Fit } from "@/lib/fit"
import { pluralize } from "@/lib/format"
import { APPROXIMATE_RADIUS_M } from "@/lib/geo"
import type { TownStreets, UniversityWithRent } from "@/services"
import { Peso } from "../peso"
import { useSpot, type StreetPlace } from "../scene-board"
import { FIVE_MINUTES_M, PanelBar } from "./campus-plan"
import { metresFrom } from "./street-plan"

/** The model is round and reaches 620 metres. A place this far out still stands on it. */
const FURTHEST_M = 596

/** The first focus can land on a flag that hasn't risen yet, because the model rises with the scroll. */
function bringUp({ currentTarget, target }: FocusEvent) {
  const { top } = currentTarget.getBoundingClientRect()
  if (target.matches(":focus-visible") && top > window.innerHeight * 0.3) currentTarget.scrollIntoView({ block: "center", behavior: "instant" })
}

/** The streets around a school as a model, drawn by scene/streets-view.ts, which also moves the words on it. */
export function CampusModel({
  school,
  places,
  best,
  town,
  note,
  toggle,
}: {
  school: UniversityWithRent
  /** Best first, so the best gets the first pick of where its flag goes. */
  places: Fit[]
  best: Fit | null
  /** Missing until its file has loaded. */
  town?: TownStreets
  /** Why this school is the one shown, when the renter hasn't picked it. */
  note?: string
  toggle: ReactNode
}) {
  const view = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const labels = useRef<HTMLDivElement>(null)

  const middle = useMemo(() => town && metresFrom(town.centre, school.coordinates), [town, school])
  const bestId = best?.listing.id
  const standing = useMemo(
    () =>
      places.flatMap((fit) => {
        const { x, y } = metresFrom(school.coordinates, fit.listing.coordinates)
        return Math.hypot(x, y) < FURTHEST_M ? [{ fit, x, y }] : []
      }),
    [places, school],
  )
  const onModel = useMemo<StreetPlace[]>(
    () => standing.map(({ fit: { listing }, x, y }) => ({ id: listing.id, x, y, best: listing.id === bestId, exact: Boolean(listing.exactLocation) })),
    [standing, bestId],
  )
  useSpot("streets", () => {
    // They rise as the whole panel is reached, words included.
    const panel = view.current?.closest<HTMLElement>(".l-campus-view")
    if (!panel || !canvas.current || !labels.current || !town || !middle) return null
    return {
      view: panel,
      canvas: canvas.current,
      labels: labels.current,
      town,
      middle,
      school: school.id,
      places: onModel,
      fiveMinutes: FIVE_MINUTES_M,
      roughly: APPROXIMATE_RADIUS_M,
    }
  })
  // The list of schools counts everything within a walk, which reaches further than the model.
  const further = Math.max(0, school.openNearby - standing.length)

  return (
    <>
      <PanelBar title={`Around ${school.shortName}`} toggle={toggle}>
        {note} {town && `${standing.length ? pluralize(standing.length, "place") : "No place"} with room here${further ? `, ${further} a longer walk away` : ""}.`}{" "}
        {standing.some(({ fit }) => !fit.listing.exactLocation) && "Each is somewhere in its shaded circle."} {town && "The dashes are about 5 minutes on foot."}
      </PanelBar>
      <div ref={view} className="l-plan l-campus-model" data-loading={!town} onFocus={bringUp}>
        <canvas ref={canvas} className="l-model" aria-hidden="true" />
        <Skeleton className="absolute inset-0 rounded-none" />
        <div ref={labels} className="absolute inset-0">
          <ul aria-label={`Places near ${school.shortName}`}>
            {standing.map(({ fit: { listing, fits, each } }) => (
              <li key={listing.id}>
                <Link
                  to={PATHS.listing(listing.id)}
                  className="l-flag"
                  data-place={listing.id}
                  data-best={listing.id === bestId}
                  data-fits={fits}
                  title={listing.name}
                >
                  <span className="sr-only">{listing.name}, </span>
                  <Peso amount={each} />
                </Link>
              </li>
            ))}
          </ul>
          <span className="l-school-name" data-school="">
            {school.shortName}
          </span>
          <p className="l-credit" data-credit="">
            <a href="https://www.openstreetmap.org/copyright" className="l-link">
              © OpenStreetMap contributors
            </a>
          </p>
        </div>
      </div>
    </>
  )
}
