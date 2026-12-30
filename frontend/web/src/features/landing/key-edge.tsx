import { keyEdgePath } from "@/lib/key-cuts"
import { cn } from "@/lib/utils"
import { useAnswers } from "./needs-context"

/** Longer than any section is wide. The drawing is cut off where the section ends. */
const LENGTH = 2200

/** The line above a section: the edge of the renter's own key, with the same five cuts. */
export function KeyEdge({ className }: { className?: string }) {
  const { cuts } = useAnswers()
  return (
    <svg className={cn("l-edge", className)} aria-hidden="true">
      <path d={keyEdgePath(cuts, LENGTH)} />
    </svg>
  )
}
