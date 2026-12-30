import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { Skeleton } from "@/components/ui/skeleton"
import { PATHS } from "@/constants/app"
import type { Fit } from "@/lib/fit"
import { APPROXIMATE_RADIUS_M, walkReachKm } from "@/lib/geo"
import { formatPeso, pluralize } from "@/lib/format"
import type { TownStreets, UniversityWithRent } from "@/services"
import { Peso } from "../peso"
import { placeFlags, type Box } from "./plan-flags"
import { drawStreets, metresFrom } from "./street-plan"

/** The plan shows this many metres above and below the school, and more to the sides when it's wide. */
const PLAN_REACH_M = 620
export const FIVE_MINUTES_M = walkReachKm(5) * 1000

/** How wide each road is drawn, in metres. Bigger roads have higher numbers. */
const ROAD_WIDTHS: Record<number, number> = { 0: 5, 1: 8, 2: 13, 3: 18 }

/** The streets are OpenStreetMap's data, so its credit always shows and nothing covers it. */
const CREDIT = { width: 214, height: 32 }

/** Letters are close enough in width that a flag's size can be worked out before it's drawn. */
const flagSize = (text: string, big: boolean) => (big ? { width: text.length * 12.6 + 28, height: 44 } : { width: text.length * 9.2 + 22, height: 36 })

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    // It calls back once straight away, when the layout is already worked out.
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/** The places whose spot is on a plan of this size, with where that spot is. */
function onPlan(places: Fit[], school: UniversityWithRent, size: { width: number; height: number }) {
  const scale = size.height / (2 * PLAN_REACH_M)
  return places.flatMap((fit) => {
    const { x, y } = metresFrom(school.coordinates, fit.listing.coordinates)
    const spot = { x: size.width / 2 + x * scale, y: size.height / 2 + y * scale }
    const inside = spot.x > 8 && spot.y > 8 && spot.x < size.width - 8 && spot.y < size.height - 8
    return inside ? [{ fit, ...spot }] : []
  })
}

/** What's being shown, above the streets or the map, with the switch between the two. */
export function PanelBar({ title, children, toggle }: { title: string; children: ReactNode; toggle: ReactNode }) {
  return (
    <div className="l-panel-bar">
      <p>
        <b>{title}</b>
        <span>{children}</span>
      </p>
      {toggle}
    </div>
  )
}

/** A flat plan of the real streets around a school, with a price flag on each place that's open. */
export function CampusPlan({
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
  const [ref, size] = useSize<HTMLDivElement>()
  const middle = useMemo(() => town && metresFrom(town.centre, school.coordinates), [town, school])
  const drawn = useMemo(() => town && middle && drawStreets(town, middle, PLAN_REACH_M * 2), [town, middle])

  const scale = size.height / (2 * PLAN_REACH_M)
  const spots = size.height ? onPlan(places, school, size) : []
  const isBest = (fit: Fit) => fit.listing.id === best?.listing.id
  const nameWidth = school.shortName.length * 8.6 + 22
  const name: Box = { x: size.width / 2 - nameWidth / 2, y: size.height / 2 + 12, width: nameWidth, height: 32 }
  const credit: Box = { x: size.width - CREDIT.width, y: size.height - CREDIT.height, ...CREDIT }
  const flags = placeFlags(
    spots.map(({ fit, x, y }) => ({ id: fit.listing.id, x, y, ...flagSize(formatPeso(fit.each), isBest(fit)) })),
    size,
    [name, credit],
  )
  const widest = scale ? size.width / 2 / scale : PLAN_REACH_M
  // The list of schools counts everything within a walk, which reaches further than the plan.
  const further = Math.max(0, school.openNearby - spots.length)
  return (
    <>
      <PanelBar title={`Around ${school.shortName}`} toggle={toggle}>
        {note} {drawn && `${spots.length ? pluralize(spots.length, "place") : "No place"} with room here${further ? `, ${further} a longer walk away` : ""}.`}{" "}
        {spots.some(({ fit }) => !fit.listing.exactLocation) && "Each is somewhere in its shaded circle."} {drawn && "The dashes are about 5 minutes on foot."}
      </PanelBar>
      <div ref={ref} className="l-plan">
        {middle && drawn ? (
          <svg viewBox={`${middle.x - widest} ${middle.y - PLAN_REACH_M} ${widest * 2} ${PLAN_REACH_M * 2}`} aria-hidden="true" className="l-streets">
            <path d={drawn.water} className="l-water" fillRule="evenodd" />
            <path d={drawn.streams} className="l-stream" />
            {drawn.roads.map(({ size: road, path }) => (
              <path key={road} d={path} className="l-road" strokeWidth={ROAD_WIDTHS[road] ?? 8} />
            ))}
            <path d={drawn.buildings} className="l-building" />
            <circle cx={middle.x} cy={middle.y} r={FIVE_MINUTES_M} className="l-five-minutes" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : (
          <Skeleton className="absolute inset-0 rounded-none" />
        )}
        {drawn && (
          <>
            <svg className="l-stems" aria-hidden="true">
              {spots.map(({ fit, x, y }) =>
                fit.listing.exactLocation ? null : <circle key={fit.listing.id} cx={x} cy={y} r={APPROXIMATE_RADIUS_M * scale} className="l-roughly" />,
              )}
              {spots.map(({ fit, x, y }, index) => {
                const flag = flags[index]
                return (
                  <g key={fit.listing.id}>
                    <path d={`M${x} ${y}L${flag.x + flag.width / 2} ${flag.y + flag.height / 2}`} />
                    <circle cx={x} cy={y} r="4.5" />
                  </g>
                )
              })}
              <circle cx={size.width / 2} cy={size.height / 2} r="7" className="l-school-spot" />
            </svg>
            <span className="l-school-name" style={{ left: name.x, top: name.y, width: name.width, height: name.height }}>
              {school.shortName}
            </span>
            <ul aria-label={`Places near ${school.shortName}`}>
              {spots.map(({ fit }, index) => {
                const { x, y, width, height } = flags[index]
                return (
                  <li key={fit.listing.id}>
                    <Link
                      to={PATHS.listing(fit.listing.id)}
                      className="l-flag"
                      data-best={isBest(fit)}
                      data-fits={fit.fits}
                      style={{ left: x, top: y, width, height }}
                      title={fit.listing.name}
                    >
                      <span className="sr-only">{fit.listing.name}, </span>
                      <Peso amount={fit.each} />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </>
        )}
        <p className="l-credit" style={CREDIT}>
          <a href="https://www.openstreetmap.org/copyright" className="l-link">
            © OpenStreetMap contributors
          </a>
        </p>
      </div>
    </>
  )
}
