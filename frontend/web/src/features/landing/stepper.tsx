import { Minus, Plus } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** A minus and a plus around a number. At either end the button stays focusable and says it can't go further. */
export function Stepper({
  value,
  min,
  max,
  onChange,
  labelledBy,
  fewer,
  more,
  buttonClassName,
  children,
}: {
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  labelledBy: string
  /** What each button does, for screen readers. */
  fewer: string
  more: string
  buttonClassName?: string
  /** The number itself. */
  children: ReactNode
}) {
  const step = (by: number) => {
    const next = Math.min(max, Math.max(min, value + by))
    if (next !== value) onChange(next)
  }
  return (
    <div role="group" aria-labelledby={labelledBy} className="l-fit-people">
      <button type="button" className={cn("l-step", buttonClassName)} aria-label={fewer} aria-disabled={value <= min} onClick={() => step(-1)}>
        <Minus aria-hidden="true" strokeWidth={2.4} />
      </button>
      {children}
      <button type="button" className={cn("l-step", buttonClassName)} aria-label={more} aria-disabled={value >= max} onClick={() => step(1)}>
        <Plus aria-hidden="true" strokeWidth={2.4} />
      </button>
    </div>
  )
}
