import { useRef } from "react"
import { Link } from "react-router"
import { ErrorState } from "@/components/feedback/states"
import { Skeleton } from "@/components/ui/skeleton"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PATHS } from "@/constants/app"
import { searchUrl } from "@/features/discovery/search-params"
import type { Fit, FitSort } from "@/lib/fit"
import { CASH_RANGE, RENT_RANGE } from "@/lib/needs"
import { pluralize } from "@/lib/format"
import { KeyEdge } from "../key-edge"
import { glideTo, goToAnswers } from "../motion/go-to"
import { useAnswers, useResults, type Results } from "../needs-context"
import { Peso } from "../peso"
import { useHas3D, useSpot } from "../scene-board"
import { CardsMotion } from "./cards-motion"
import { Kinds } from "./kinds"
import { PlaceCard, type CardSize } from "./place-card"
import "./places.css"

/** Each order, and what it makes of the first place. */
const SORTS: Record<FitSort, { label: string; first: string }> = {
  fit: { label: "Best fit", first: "Your best fit" },
  rent: { label: "Lowest rent", first: "Lowest rent that fits" },
  cash: { label: "Lowest move-in cost", first: "Least cash to move in" },
  near: { label: "Nearest to a school", first: "Nearest that fits" },
  confirmed: { label: "Recently confirmed", first: "Confirmed most recently" },
}

/** The search page has the rest. */
const MOST_CARDS = 24

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** "For 2 people with ₱3,000 each a month and ₱6,000 each to move in, close to UdD." */
function Asked() {
  const { place } = useAnswers()
  const { rent, cash, people } = useResults().needs
  const each = people > 1 ? " each" : ""
  return (
    <p className="l-asked">
      For {pluralize(people, "person", "people")} with <Peso amount={rent} orMore={rent >= RENT_RANGE.max} />
      {each} a month and <Peso amount={cash} orMore={cash >= CASH_RANGE.max} />
      {each} to move in{place && `, close to ${place.label}`}.{" "}
      <button type="button" className="l-link" onClick={goToAnswers}>
        Change
      </button>
    </p>
  )
}

function Heading({ status, count }: { status: Results["status"]; count: number }) {
  return (
    <h2 id="places-title" className="l-h2" aria-live="polite">
      {status === "ready" ? `${count} ${count === 1 ? "place fits" : "places fit"} you` : "Places that fit you"}
    </h2>
  )
}

function Toolbar({ rest }: { rest: number }) {
  const { sort, setSort } = useAnswers()
  return (
    <div className="l-toolbar">
      <div className="l-sort">
        <span id="sort-by">Sort by</span>
        <Select value={sort} onValueChange={(next) => setSort(next as FitSort)}>
          <SelectTrigger aria-labelledby="sort-by sort-by-value">
            <span id="sort-by-value">
              <SelectValue>{SORTS[sort].label}</SelectValue>
            </span>
          </SelectTrigger>
          <SelectContent position="popper" align="start" sideOffset={6} collisionPadding={12} className="l-options">
            {(Object.keys(SORTS) as FitSort[]).map((id) => (
              <SelectItem key={id} value={id}>
                {SORTS[id].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {rest > 0 && (
        <a href="#not-quite" className="l-link l-link-tall" onClick={glideTo("not-quite")}>
          {notQuite(rest)}
        </a>
      )}
    </div>
  )
}

const notQuite = (count: number) => `${count} ${count === 1 ? "doesn't" : "don't"} quite fit`

/** Said when the group that fits is empty. */
function NothingFits({ closest }: { closest?: Fit }) {
  const { kind, setKind } = useAnswers()
  return (
    <div className="l-nothing" data-flip-id="nothing">
      {closest ? (
        <>
          <h3 className="l-group-title">Nothing fits all of that yet</h3>
          <p>
            <Link to={PATHS.listing(closest.listing.id)} className="l-link">
              {closest.listing.name}
            </Link>{" "}
            comes closest: {closest.problems.map(({ text }) => lowerFirst(text)).join(", ")}.
          </p>
        </>
      ) : (
        <>
          <h3 className="l-group-title">{kind ? "No places of this kind" : "No places listed yet"}</h3>
          {kind && (
            <button type="button" className="l-button mt-4" onClick={() => setKind(null)}>
              Show everything
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** The shapes of the cards to come, at their final sizes. */
function CardShapes() {
  return (
    <div className="l-cards" role="status" aria-label="Loading places">
      {(["best", "fits", "fits", "fits"] as const).map((size, index) => (
        <div key={index} className="l-card" data-size={size}>
          <Skeleton className="l-card-picture rounded-none" />
          <div className="l-card-text space-y-3">
            <Skeleton className="h-7 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  )
}

function Cards() {
  const results = useResults()
  const { fitting, rest, sort, needs } = results
  const fits = fitting.slice(0, MOST_CARDS)
  const others = rest.slice(0, MOST_CARDS - fits.length)
  const card = (fit: Fit, size: CardSize) => (
    <PlaceCard key={fit.listing.id} fit={fit} size={size} tag={size === "best" ? SORTS[sort].first : undefined} people={needs.people} />
  )
  // One list with keys, so a place that moves between the groups keeps its card and can grow or shrink.
  const list = [
    ...(fits.length ? fits.map((fit, index) => card(fit, index ? "fits" : "best")) : [<NothingFits key="nothing" closest={rest[0]} />]),
    ...(others.length
      ? [
          <div key="not-quite" id="not-quite" className="l-not-quite" data-flip-id="not-quite">
            <KeyEdge />
            <h3 className="l-group-title">{notQuite(rest.length)}</h3>
            <p>What stands in the way of each one.</p>
          </div>,
          ...others.map((fit) => card(fit, "rest")),
        ]
      : []),
  ]
  return (
    <CardsMotion changesWith={results} className="l-cards">
      {list}
    </CardsMotion>
  )
}

/** Every place, sorted into the ones that fit and the ones that don't quite. */
export function Places() {
  const { place } = useAnswers()
  const { status, updating, retry, needs, kind, fitting, rest } = useResults()
  const has3D = useHas3D()
  const section = useRef<HTMLElement>(null)
  const lock = useRef<HTMLElement>(null)
  useSpot("places", () => section.current && lock.current && { section: section.current, lock: lock.current, best: fitting[0]?.listing.id ?? null })
  return (
    <section ref={section} id="find" className="l-places" aria-labelledby="places-title" aria-busy={status === "loading" || updating}>
      <div className="l-places-top">
        <Heading status={status} count={fitting.length} />
        <Asked />
      </div>
      <Kinds />
      {status === "error" ? (
        <ErrorState title="The places didn't load" onRetry={retry} />
      ) : status === "loading" ? (
        <>
          <div className="l-toolbar" />
          <CardShapes />
        </>
      ) : (
        <>
          <Toolbar rest={rest.length} />
          <Cards />
          <p className="l-search-all">
            <Link to={searchUrl({ near: place?.slug, types: kind ? [kind] : undefined, priceMax: needs.rent < RENT_RANGE.max ? needs.rent : undefined })} className="l-link l-link-tall">
              Search all places
            </Link>
          </p>
        </>
      )}
      {has3D && <i ref={lock} className="l-lock" aria-hidden="true" />}
    </section>
  )
}
