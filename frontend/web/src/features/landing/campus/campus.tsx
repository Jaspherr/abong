import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate } from "react-router"
import { MapView } from "@/components/maps/map-view"
import type { MapMarker } from "@/components/maps/types"
import { Button } from "@/components/ui/button"
import { PATHS } from "@/constants/app"
import { placeFromFilters } from "@/features/discovery/place-filters"
import type { Fit } from "@/lib/fit"
import { formatPesoShort } from "@/lib/format"
import { places, streetsService, type UniversityWithRent } from "@/services"
import { KeyEdge } from "../key-edge"
import { prefersReducedMotion } from "../motion/reduced-motion"
import { useAnswers, useResults } from "../needs-context"
import { useHas3D } from "../scene-board"
import { CampusModel } from "./campus-model"
import { CampusPlan, PanelBar } from "./campus-plan"
import { metresFrom, reachesSchool } from "./street-plan"
import { useTownStreets } from "./use-town-streets"
import "./campus.css"

/** Whether the section is within about one screen, so its streets load just before they're needed. */
function useNearby() {
  const ref = useRef<HTMLElement>(null)
  const [nearby, setNearby] = useState(false)
  useEffect(() => {
    const section = ref.current
    if (!section || nearby) return
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setNearby(true), { rootMargin: "100% 0px" })
    observer.observe(section)
    return () => observer.disconnect()
  }, [nearby])
  return [ref, nearby] as const
}

/** Where a list has to be scrolled to so one item is fully in view, with a little of its neighbour. */
function scrollFor(start: number, size: number, scrolled: number, view: number) {
  if (start - PEEK < scrolled) return start - PEEK
  return Math.max(scrolled, start + size + PEEK - view)
}
const PEEK = 16

function SchoolList({ shown }: { shown?: UniversityWithRent }) {
  const { schools, setPlace } = useAnswers()
  const ref = useRef<HTMLDivElement>(null)

  // Only the list moves, never the page.
  useEffect(() => {
    const list = ref.current
    const button = list?.querySelector<HTMLElement>("[aria-pressed=true]")
    if (!list || !button) return
    list.scrollTo({
      left: scrollFor(button.offsetLeft, button.offsetWidth, list.scrollLeft, list.clientWidth),
      top: scrollFor(button.offsetTop, button.offsetHeight, list.scrollTop, list.clientHeight),
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    })
  }, [shown?.id])

  return (
    <div ref={ref} className="l-schools" role="group" aria-label="Schools">
      {schools.map((school) => (
        <button key={school.id} type="button" aria-pressed={school.id === shown?.id} onClick={() => setPlace(placeFromFilters({ near: school.slug }))}>
          <span>
            <b>{school.shortName}</b>
            <small>
              {school.name}, {places.municipalityName(school.municipalityId)}
            </small>
          </span>
          <span className="l-school-count">
            {school.openNearby}
            <span className="sr-only"> open {school.openNearby === 1 ? "place" : "places"} within a walk</span>
          </span>
        </button>
      ))}
    </div>
  )
}

/** The app's own map, on the same spot. Nothing is requested from the map provider until this is shown. */
function FlatMap({ school, open }: { school: UniversityWithRent; open: Fit[] }) {
  const navigate = useNavigate()
  const markers: MapMarker[] = [
    ...open.map(({ listing, each }) => ({
      id: listing.id,
      kind: "listing" as const,
      position: listing.coordinates,
      label: formatPesoShort(each),
      price: each,
      title: listing.name,
      verified: listing.isVerified,
    })),
    { id: "school", kind: "place", position: school.coordinates, title: school.shortName },
  ]
  return (
    <MapView
      key={school.id}
      label={`Map around ${school.shortName}`}
      markers={markers}
      center={school.coordinates}
      zoom={15}
      fitToMarkers={false}
      yieldsToPage
      onMarkerClick={(id) => id !== "school" && void navigate(PATHS.listing(id))}
      className="min-h-0 flex-1"
    />
  )
}

/** Said in place of the plan. The map is offered, not opened, because opening it asks the map provider for pictures. */
function NoStreets({ title, text, onRetry, onMap }: { title: string; text: string; onRetry?: () => void; onMap: () => void }) {
  return (
    <div role="status" className="l-no-streets">
      <h3 className="l-group-title">{title}</h3>
      <p>{text}</p>
      <div className="flex flex-wrap gap-2">
        {onRetry && <Button onClick={onRetry}>Try again</Button>}
        <Button variant={onRetry ? "outline" : "default"} onClick={onMap}>
          Show the map
        </Button>
      </div>
    </div>
  )
}

/** A plan with no road this close to the school has nothing to show. */
const NEAREST_ROAD_M = 200

/** The streets around a school, and what's open on them. */
export function Campus() {
  const { schools, place } = useAnswers()
  const { best, everyKind } = useResults()
  const [ref, nearby] = useNearby()
  const [view, setView] = useState<"streets" | "map">("streets")
  const has3D = useHas3D()

  const chosen = schools.find((school) => school.slug === place?.slug)
  const nearest = best?.listing.nearestUniversity?.university.id
  const school = chosen ?? schools.find(({ id }) => id === nearest) ?? schools[0]
  const streets = useTownStreets(school?.municipalityId ?? "", nearby && Boolean(school))
  const outside =
    school &&
    (!streetsService.hasTown(school.municipalityId) ||
      (streets.data && !reachesSchool(streets.data, metresFrom(streets.data.centre, school.coordinates), NEAREST_ROAD_M)))
  // Best first, whatever the order chosen above.
  const open = useMemo(() => {
    const places = everyKind.filter(({ listing }) => listing.slots.open > 0)
    return best ? [...places.filter((fit) => fit === best), ...places.filter((fit) => fit !== best)] : places
  }, [everyKind, best])
  const note = chosen ? undefined : "The school nearest your best fit."
  const Streets = has3D ? CampusModel : CampusPlan
  const toggle = (
    <div className="l-switch" role="group" aria-label="How to show the streets">
      {(["streets", "map"] as const).map((option) => (
        <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}>
          {option === "map" ? "Map" : has3D ? "Model" : "Streets"}
        </button>
      ))}
    </div>
  )

  return (
    <section ref={ref} id="campus" className="l-section" aria-labelledby="campus-title">
      <KeyEdge />
      <h2 id="campus-title" className="l-h2">
        Walk to class
      </h2>
      <p className="l-intro">
        {has3D
          ? "Pick your school and its streets rise around it. Your key stands where you fit best."
          : "Pick your school to see what's open on the streets around it. Yellow is where you fit best."}{" "}
        <Link to={PATHS.schools} className="l-link text-foreground">
          All schools
        </Link>
      </p>
      {school && (
        <div className="l-campus">
          <SchoolList shown={school} />
          <div className="l-campus-view">
            {view === "map" ? (
              <>
                <PanelBar title={`Around ${school.shortName}`} toggle={toggle}>
                  {note} Pins are approximate.
                </PanelBar>
                <FlatMap school={school} open={open} />
              </>
            ) : outside ? (
              <NoStreets
                title={`No street plan around ${school.shortName} yet`}
                text="The map covers it, with the same places and prices."
                onMap={() => setView("map")}
              />
            ) : streets.isError ? (
              <NoStreets
                title="The streets didn't load"
                text="Check your connection, or use the map instead."
                onRetry={() => void streets.refetch()}
                onMap={() => setView("map")}
              />
            ) : (
              <Streets school={school} places={open} best={best} town={streets.data} note={note} toggle={toggle} />
            )}
          </div>
        </div>
      )}
    </section>
  )
}
