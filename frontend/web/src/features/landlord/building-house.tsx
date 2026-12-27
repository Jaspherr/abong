import { cn } from "@/lib/utils"

/** In building order. The sign goes up when everything is ready to list. */
const PARTS = [
  { id: "ground", d: "M4 110H156" },
  { id: "walls", d: "M30 110V54M130 110V54M30 54H130" },
  { id: "windows", d: "M42 66H62V86H42ZM52 66V86M98 66H118V86H98ZM108 66V86" },
  { id: "door", d: "M69 110V83A11 11 0 0 1 91 83V110M85 98V99" },
  { id: "roof", d: "M18 56L80 14L142 56M80 14V8" },
  { id: "sign", d: "M145 110V78M134 78H156V92H134ZM139 83H151M139 87H147" },
] as const

/** A house that gains a part with every finished section of the form. The dashes show what's still to come. */
export function BuildingHouse({ finished, className }: { finished: number; className?: string }) {
  return (
    <svg viewBox="0 0 160 116" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-building-house="" className={className}>
      <g className="stroke-foreground/35" strokeWidth="1" strokeDasharray="2 4">
        {PARTS.map(({ id, d }) => (
          <path key={id} d={d} />
        ))}
      </g>
      <g className="stroke-primary" strokeWidth="2.25">
        {PARTS.map(({ id, d }, index) => {
          const built = index < finished
          return (
            <path
              key={id}
              d={d}
              pathLength={1}
              strokeDasharray={1}
              data-part={id}
              data-built={built}
              // Its opacity hides the dot a round line end leaves where the line hasn't started.
              className={cn(
                "transition-[stroke-dashoffset,opacity] ease-soft motion-reduce:transition-none",
                built ? "opacity-100 duration-700 [stroke-dashoffset:0]" : "opacity-0 duration-200 [stroke-dashoffset:1]",
              )}
            />
          )
        })}
      </g>
    </svg>
  )
}
