import { cn } from "@/lib/utils"

/** Slots taken out of all of them. One segment per slot for small places, a plain bar for large ones. */
export function OccupancyBar({ occupied, capacity, className }: { occupied: number; capacity: number; className?: string }) {
  const label = <span className="text-xs text-muted-foreground tabular">{`${occupied} of ${capacity} taken`}</span>
  if (capacity <= 8) {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <div className="flex gap-0.5" aria-hidden="true">
          {Array.from({ length: capacity }, (_, i) => (
            <span key={i} className={cn("h-1.5 w-2.5 rounded-full sm:w-3.5", i < occupied ? "bg-ink/70" : "bg-success/35")} />
          ))}
        </div>
        {label}
      </div>
    )
  }
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-success/35" aria-hidden="true">
        <div className="h-full rounded-full bg-ink/70" style={{ width: `${(occupied / capacity) * 100}%` }} />
      </div>
      {label}
    </div>
  )
}
