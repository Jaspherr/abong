import { cn } from "@/lib/utils"

const WINDOWS = [
  [12, 21],
  [30, 21],
  [21, 11],
] as const

/** A small line house. Its windows are lit only when something is open. With `arrives`, they light up as it appears. */
export function LineHouse({ lit = false, arrives = false, className }: { lit?: boolean; arrives?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 48 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" data-line-house={lit ? "lit" : "unlit"} className={className}>
      <g className="fill-mango">
        {WINDOWS.map(([x, y], index) => (
          <rect
            key={x}
            x={x}
            y={y}
            width="6"
            height="6"
            style={{ transitionDelay: lit ? `${index * (arrives ? 50 : 70)}ms` : undefined }}
            className={cn(
              "transition-opacity ease-soft motion-reduce:transition-none",
              arrives ? "duration-200 starting:opacity-0" : "duration-300",
              lit ? "opacity-100" : "opacity-0",
            )}
          />
        ))}
      </g>
      <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19L24 3L44 19M8 16V36M40 16V36M2 36H46M21 36V27H27V36" />
        {WINDOWS.map(([x, y]) => (
          <rect key={x} x={x} y={y} width="6" height="6" />
        ))}
      </g>
    </svg>
  )
}
