import { Link } from "react-router"
import { useSeen } from "@/hooks/use-seen"
import { formatPeso, pluralize } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { MunicipalityWithCount } from "@/services"
import { PROVINCE, dotSize, raisedBy } from "./province-outline"
import { searchUrl } from "./search-params"

/*
 * The whole province, with its towns placed from real coordinates using an equirectangular
 * projection corrected for latitude (~16°N).
 */
const BOUNDS = { west: 119.7, east: 120.98, north: 16.48, south: 15.58 }
const X_SCALE = 576 // px per degree longitude (600 × cos 16°)
const Y_SCALE = 600 // px per degree latitude
const WIDTH = (BOUNDS.east - BOUNDS.west) * X_SCALE
const HEIGHT = (BOUNDS.north - BOUNDS.south) * Y_SCALE

const project = (lat: number, lng: number) => ({
  x: (lng - BOUNDS.west) * X_SCALE,
  y: (BOUNDS.north - lat) * Y_SCALE,
})

const OUTLINE =
  PROVINCE.map(([lat, lng], i) => {
    const { x, y } = project(lat, lng)
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join("") + "Z"

/** Label side per town, chosen by hand where neighbours would collide. */
const LABEL_SIDE: Record<string, "left" | "right" | "top" | "bottom"> = {
  lingayen: "left",
  binmaley: "bottom",
  dagupan: "top",
  "san-carlos": "left",
}

/** Too close to Dagupan for a name on a phone, until they're pointed at. The town list beside the map has them too. */
const CROWDED = new Set(["binmaley", "calasiao"])

const LABEL_POSITION = {
  left: "right-full top-1/2 mr-1.5 -translate-y-1/2",
  right: "left-full top-1/2 ml-1.5 -translate-y-1/2",
  top: "bottom-full left-1/2 mb-1 -translate-x-1/2",
  bottom: "top-full left-1/2 mt-0.5 -translate-x-1/2",
} as const

/** Towns as lights on the province: the more slots open, the bigger the light and the higher it stands. */
export function ProvinceMap({ towns, className }: { towns: MunicipalityWithCount[]; className?: string }) {
  const most = Math.max(0, ...towns.map((town) => town.openSlots))
  // They rise once the map is on screen.
  const [ref, seen] = useSeen<HTMLDivElement>()

  return (
    <div ref={ref} className={cn("relative w-full", className)} style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="absolute inset-0 size-full" aria-hidden="true">
        <defs>
          <pattern id="gulf-lines" width="14" height="8" patternUnits="userSpaceOnUse">
            <path d="M0 4 Q3.5 1 7 4 T14 4" fill="none" stroke="#a9c4c9" strokeWidth="0.9" />
          </pattern>
        </defs>
        {/* The gulf, open to the north, under the land. */}
        <path d={`M${project(16.48, 119.94).x} 0L${project(16, 120.05).x} ${project(16, 120.05).y}H${project(16, 120.4).x}L${project(16.48, 120.34).x} 0Z`} fill="url(#gulf-lines)" />
        <path d={OUTLINE} className="fill-card stroke-foreground/60" strokeWidth="1.5" strokeLinejoin="round" />
        <text x={project(16.3, 120.19).x} y={project(16.3, 120.19).y} className="fill-[#3f6c76] font-heading text-lead font-semibold" textAnchor="middle">
          Lingayen Gulf
        </text>
      </svg>

      {towns.map((town) => {
        const { x, y } = project(town.coordinates.lat, town.coordinates.lng)
        const size = dotSize(town.openSlots, most)
        const open = town.openSlots > 0
        const raised = raisedBy(town.openSlots, most)
        const side = LABEL_SIDE[town.id] ?? "right"
        return (
          <Link
            key={town.id}
            to={searchUrl({ location: town.slug })}
            // The dot can be as small as 10px; the link stays 24px so it's easier to tap.
            className="group absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full outline-none hover:z-10 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            style={{ left: `${(x / WIDTH) * 100}%`, top: `${(y / HEIGHT) * 100}%` }}
            aria-label={`${town.name}: ${open ? `${pluralize(town.openSlots, "slot")} open` : "nothing open right now"}${town.priceFrom ? `, from ${formatPeso(town.priceFrom)}` : ""}`}
          >
            <span className="relative block transition-transform max-sm:scale-80 motion-safe:group-hover:scale-115 motion-safe:group-focus-visible:scale-115" style={{ width: size, height: size }}>
              {/* The side of the raised town, from the ground up to its light. */}
              {open && (
                <span
                  className="absolute inset-x-0 bottom-0 origin-bottom rounded-full bg-foreground/80 transition-transform duration-700 ease-soft"
                  style={{ top: -raised, transform: seen ? undefined : `scaleY(${size / (size + raised)})` }}
                />
              )}
              <span
                data-dot={open ? "open" : "none"}
                className={cn("absolute inset-0 rounded-full border-[1.5px] border-foreground/75 transition-transform duration-700 ease-soft", open ? "bg-mango" : "bg-card")}
                style={{ transform: seen && raised ? `translateY(${-raised}px)` : undefined }}
              />
            </span>
            <span
              className={cn("pointer-events-none absolute text-caption font-semibold whitespace-nowrap text-ink", LABEL_POSITION[side], CROWDED.has(town.id) && "max-sm:hidden max-sm:group-hover:block max-sm:group-focus-visible:block")}
              // A name above a town clears its light, wherever that ends up.
              style={side === "top" ? { marginBottom: raised + Math.max(0, size / 2 - 12) + 2 } : undefined}
            >
              <span className="rounded-sm bg-card/85 px-0.5">{town.name.replace(" City", "")}</span>
              {open && (
                <span className="ml-1 hidden rounded-sm bg-ink px-1.5 py-0.5 text-white transition-opacity group-hover:inline-block group-focus-visible:inline-block starting:opacity-0">
                  {town.openSlots} open
                </span>
              )}
            </span>
          </Link>
        )
      })}
    </div>
  )
}
