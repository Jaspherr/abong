import { MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { InquiryDialog } from "@/features/inquiries/inquiry-dialog"
import { bedStates, type BedState } from "@/lib/availability"
import { cn } from "@/lib/utils"
import type { Listing } from "@/types"
import { unitStatus } from "./listing-utils"

const BED: Record<BedState, { label: string; className: string }> = {
  open: { label: "Open", className: "fill-mango" },
  taken: { label: "Taken", className: "fill-muted-foreground/45" },
  later: { label: "Not open yet", className: "fill-card" },
}

/** A bed from above: frame, pillow and the fold of the blanket. A whole unit gets a wide one. */
function Bed({ state, wide }: { state: BedState; wide?: boolean }) {
  const width = wide ? 34 : 20
  return (
    <svg viewBox={`0 0 ${width} 30`} fill="none" data-bed={state} aria-hidden="true" className="h-8 w-auto shrink-0">
      <rect x="1" y="1" width={width - 2} height="28" rx="3" className={BED[state].className} />
      <g className="stroke-foreground/70" strokeWidth="1.25" strokeDasharray={state === "later" ? "3 2.5" : undefined}>
        <rect x="1" y="1" width={width - 2} height="28" rx="3" />
        <path d={`M1 12H${width - 1}`} />
        {wide ? <path d="M5 4.5H15V8.5H5ZM19 4.5H29V8.5H19Z" /> : <path d="M5 4.5H15V8.5H5Z" />}
      </g>
    </svg>
  )
}

/**
 * Each room as a plain cell with its beds in it. It shows how many are open, not where they stand.
 * Picking a room carries it over to the costs and to a message.
 */
export function BedDiagram({
  listing,
  active,
  onActive,
  picked,
  onPick,
}: {
  listing: Listing
  /** The room being pointed at here or in the list below, or else the picked one. */
  active?: string
  onActive: (unitId: string) => (on: boolean) => void
  picked?: string
  onPick: (unitId: string | undefined) => void
}) {
  const { units } = listing
  const rooms = units.map((unit) => ({ unit, beds: bedStates(unit), status: unitStatus(unit) }))
  const shown = (Object.keys(BED) as BedState[]).filter((state) => rooms.some(({ beds }) => beds.includes(state)))
  const pickedUnit = units.find((unit) => unit.id === picked)

  if (!units.length) return null

  return (
    <figure className="space-y-3">
      <ul aria-label="Beds in each room" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {rooms.map(({ unit, beds, status }) => (
          <li key={unit.id} className="min-w-0">
            <button
              type="button"
              aria-pressed={unit.id === picked}
              data-active={unit.id === active}
              onClick={() => onPick(unit.id === picked ? undefined : unit.id)}
              onPointerEnter={(event) => event.pointerType !== "touch" && onActive(unit.id)(true)}
              onPointerLeave={() => onActive(unit.id)(false)}
              onFocus={() => onActive(unit.id)(true)}
              onBlur={() => onActive(unit.id)(false)}
              className={cn(
                "flex h-full w-full cursor-pointer flex-col justify-between gap-3 rounded-md border-2 border-foreground/25 bg-card p-3 text-left outline-none",
                "transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                unit.id === active && "border-primary bg-secondary",
              )}
            >
              <span className="flex flex-wrap gap-1.5">
                {beds.map((state, index) => (
                  <Bed key={index} state={state} wide={unit.pricing === "per-unit"} />
                ))}
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 text-meta font-semibold wrap-anywhere">{unit.name}</span>
                <span className="sr-only">, </span>
                <span className="block text-caption text-muted-foreground">{status.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-caption text-muted-foreground">
        <span>Diagram of beds per room, not a floor plan.</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          {shown.map((state) => (
            <span key={state} className="inline-flex items-center gap-1.5">
              <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3">
                <rect x="1" y="1" width="10" height="10" rx="2" strokeDasharray={state === "later" ? "2.5 2" : undefined} className={cn("stroke-foreground/70", BED[state].className)} />
              </svg>
              {BED[state].label}
            </span>
          ))}
        </span>
      </figcaption>
      {/* Always there, so the change is announced. */}
      <div role="status" className={cn(pickedUnit && "flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary px-3 py-2.5 text-sm")}>
        {pickedUnit && (
          <>
            <span>
              <span className="font-semibold">{pickedUnit.name}</span> is picked. The costs above are for this room.
            </span>
            <InquiryDialog listing={listing} unitId={pickedUnit.id}>
              <Button size="sm" className="pointer-coarse:h-11" disabled={pickedUnit.status === "occupied"}>
                <MessageSquare aria-hidden="true" />
                Ask about this room
              </Button>
            </InquiryDialog>
          </>
        )}
      </div>
    </figure>
  )
}
