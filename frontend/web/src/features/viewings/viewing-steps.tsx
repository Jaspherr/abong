import { Fragment } from "react"
import { cn } from "@/lib/utils"
import type { ViewingStage } from "@/types"

const STEPS = ["Requested", "Confirmed", "Visited"] as const

/** The step each stage has reached. Viewings that won't go ahead aren't on the line. */
const REACHED: Partial<Record<ViewingStage, number>> = {
  "needs-reply": 0,
  upcoming: 1,
  "awaiting-outcome": 1,
  happened: 2,
  completed: 2,
}

/** How far along a viewing is. The line draws on to the next step when the stage changes. */
export function ViewingSteps({ stage, className }: { stage: ViewingStage; className?: string }) {
  const reached = REACHED[stage]
  if (reached === undefined) return null
  return (
    <ol aria-label="Viewing progress" className={cn("flex max-w-sm items-center gap-2 text-caption", className)}>
      {STEPS.map((step, index) => {
        const done = index <= reached
        return (
          <Fragment key={step}>
            {index > 0 && (
              <li role="presentation" aria-hidden="true" className="h-0.5 min-w-3 flex-1 overflow-hidden rounded-full bg-border">
                <span
                  data-step-line
                  className={cn("block h-full origin-left bg-primary transition-[scale] duration-300 ease-soft motion-reduce:transition-none", done ? "scale-x-100" : "scale-x-0")}
                />
              </li>
            )}
            <li aria-current={index === reached ? "step" : undefined} className={cn("transition-colors", index === reached ? "font-semibold text-foreground" : "text-muted-foreground")}>
              {step}
            </li>
          </Fragment>
        )
      })}
    </ol>
  )
}
