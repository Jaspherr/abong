import { useEffect, useState } from "react"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useSeen } from "@/hooks/use-seen"
import { cn } from "@/lib/utils"

type View = "street" | "inside" | "floors"

const VIEWS: { id: View; label: string }[] = [
  { id: "street", label: "From the street" },
  { id: "inside", label: "Inside" },
  { id: "floors", label: "Floor by floor" },
]

/** Three rooms to a floor. True is an open bed. A room with two has a bunk. */
const FLOORS = [
  { id: "upper", name: "Upper floor", top: 150, rooms: [[true, false], [false, false], [true]] },
  { id: "ground", name: "Ground floor", top: 236, rooms: [[false, true], [false], [false, false]] },
] as const

const LEFT = 110
const ROOM_WIDTH = 100
const FLOOR_HEIGHT = 80
const RIGHT = LEFT + ROOM_WIDTH * 3

const openBeds = (rooms: readonly (readonly boolean[])[]) => rooms.flat().filter(Boolean).length
const allBeds = (rooms: readonly (readonly boolean[])[]) => rooms.flat().length
const OPEN = FLOORS.reduce((sum, floor) => sum + openBeds(floor.rooms), 0)

/** A bed from the side: mattress, pillow and legs. A bunk stacks two on the same posts. */
function Beds({ x, floor, beds }: { x: number; floor: number; beds: readonly boolean[] }) {
  return (
    <g>
      {beds.map((open, index) => {
        const y = floor - 20 - index * 26
        return (
          <g key={index} data-bed={open ? "open" : "taken"}>
            <rect x={x} y={y} width="60" height="9" rx="2" className={open ? "fill-mango" : "fill-primary-foreground/25"} />
            <path d={`M${x + 4} ${y}v-5h14v5`} />
          </g>
        )
      })}
      <path d={`M${x} ${floor - 26 - (beds.length - 1) * 26}V${floor}M${x + 60} ${floor - 20 - (beds.length - 1) * 26}V${floor}`} />
    </g>
  )
}

/** Two windows a room upstairs and, downstairs, a door in the middle. As everywhere, one is lit for each open bed. */
function Front({ floor }: { floor: (typeof FLOORS)[number] }) {
  const ground = floor.id === "ground"
  const windows = [0, 1, 2].flatMap((room) => (ground && room === 1 ? [] : [16, 58].map((x) => LEFT + room * ROOM_WIDTH + x)))
  const lit = openBeds(floor.rooms)
  return (
    <g data-front="">
      <rect x={LEFT} y={floor.top} width={ROOM_WIDTH * 3} height={FLOOR_HEIGHT} className="fill-primary" />
      {windows.map((x, index) => (
        <g key={x}>
          <rect x={x} y={floor.top + 22} width="26" height="32" {...(index < lit && { "data-lit-window": "", className: "fill-mango" })} />
          <path d={`M${x + 13} ${floor.top + 22}v32M${x} ${floor.top + 38}h26`} />
        </g>
      ))}
      {ground && <path d={`M242 ${floor.top + FLOOR_HEIGHT}V${floor.top + 34}a18 18 0 0 1 36 0V${floor.top + FLOOR_HEIGHT}M271 ${floor.top + 54}v2`} />}
    </g>
  )
}

function House({ view }: { view: View }) {
  const lift = { roof: view === "floors" ? -64 : 0, upper: view === "floors" ? -32 : 0, ground: 0 }
  const moving = "transition-transform duration-500 ease-[cubic-bezier(0.77,0,0.175,1)]"
  return (
    <svg
      viewBox="60 0 400 340"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-view={view}
      className={cn(
        "w-full",
        // The front comes off towards the viewer.
        "[&_[data-front]]:origin-center [&_[data-front]]:transition-[scale,opacity] [&_[data-front]]:duration-500 [&_[data-front]]:ease-[cubic-bezier(0.77,0,0.175,1)] [&_[data-front]]:[transform-box:fill-box]",
        view !== "street" && "[&_[data-front]]:scale-105 [&_[data-front]]:opacity-0",
      )}
    >
      <path d="M70 322H450" />
      {[...FLOORS].reverse().map((floor) => (
        <g key={floor.id} data-floor={floor.id} className={moving} style={{ transform: `translateY(${lift[floor.id]}px)` }}>
          <rect data-shell="" x={LEFT} y={floor.top} width={ROOM_WIDTH * 3} height={FLOOR_HEIGHT} />
          <path d={`M${LEFT + ROOM_WIDTH} ${floor.top}v${FLOOR_HEIGHT}M${LEFT + ROOM_WIDTH * 2} ${floor.top}v${FLOOR_HEIGHT}M${LEFT - 8} ${floor.top + FLOOR_HEIGHT + 6}H${RIGHT + 8}V${floor.top + FLOOR_HEIGHT}H${LEFT - 8}Z`} />
          {floor.rooms.map((beds, room) => (
            <Beds key={room} x={LEFT + room * ROOM_WIDTH + 20} floor={floor.top + FLOOR_HEIGHT} beds={beds} />
          ))}
          <Front floor={floor} />
        </g>
      ))}
      <g data-roof="" className={moving} style={{ transform: `translateY(${lift.roof}px)` }}>
        <path d="M90 150L260 74L430 150Z" className="fill-primary" />
        <path d="M112 142L260 85L408 142M244 108h32v22h-32Z" />
      </g>
    </svg>
  )
}

/** An example house for landlords: seen from the street, then with its front off, then one floor at a time. */
export function OpeningHouse() {
  const still = useMediaQuery("(prefers-reduced-motion: reduce)")
  const [ref, seen] = useSeen<HTMLDivElement>()
  const [chosen, setChosen] = useState<View>()
  const [opened, setOpened] = useState(false)
  const view = chosen ?? (still || opened ? "inside" : "street")

  // Opens by itself, once, after a moment to take in the front.
  useEffect(() => {
    if (!seen) return
    const timer = setTimeout(() => setOpened(true), 700)
    return () => clearTimeout(timer)
  }, [seen])

  return (
    <section className="container-page grid grid-cols-1 items-center gap-8 pt-16 sm:pt-20 lg:grid-cols-2 lg:gap-14 lg:pt-24" aria-labelledby="house-title">
      <div className="space-y-5">
        <h2 id="house-title" className="type-section-title">
          One house, room by room.
        </h2>
        <div role="group" aria-label="Look at the house" className="flex flex-wrap gap-2">
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setChosen(id)}
              className={cn(
                "inline-flex h-10 items-center rounded-lg border px-3.5 text-sm font-semibold transition-colors pointer-coarse:h-11",
                view === id ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:border-ink/40",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {/* The three captions share one cell, so the page doesn't move when they change. */}
        <div className="grid max-w-[49ch] text-body text-muted-foreground" aria-live={chosen ? "polite" : "off"}>
          {VIEWS.map(({ id }) => (
            <div key={id} className={cn("col-start-1 row-start-1 transition-opacity", view === id ? "opacity-100" : "invisible opacity-0")}>
              {id === "street" && <p>Renters see one listing for the whole house. A lit window means an open slot, so this one has {OPEN} slots open.</p>}
              {id === "inside" && <p>Behind it, every room keeps its own beds, price and availability. The {OPEN} gold beds are open, and the grey ones are taken.</p>}
              {id === "floors" && (
                <>
                  <p>Go through your rooms and mark each bed as people move in and out.</p>
                  <ul className="mt-2">
                    {FLOORS.map(({ id: floor, name, rooms }) => (
                      <li key={floor}>
                        {name}: {openBeds(rooms)} of {allBeds(rooms)} beds open
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
      <figure ref={ref} className="mx-auto w-full max-w-xl lg:max-w-none">
        <div className="rounded-2xl bg-primary px-4 py-6 text-primary-foreground sm:px-8">
          <House view={view} />
        </div>
        <figcaption className="mt-2 text-caption text-muted-foreground">An example house, not a real listing.</figcaption>
      </figure>
    </section>
  )
}
