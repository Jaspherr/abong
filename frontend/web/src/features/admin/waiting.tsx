import { Clock3, TriangleAlert } from "lucide-react"
import { waitingFor } from "@/lib/waiting"
import { cn } from "@/lib/utils"

/** How long an item has been in a queue. Late ones say so in words, not only in red. */
export function Waiting({ since, className }: { since: string; className?: string }) {
  const { label, overdue } = waitingFor(since)
  const Icon = overdue ? TriangleAlert : Clock3
  return (
    <span className={cn("inline-flex items-center gap-1 text-caption tabular", overdue ? "font-semibold text-destructive" : "text-muted-foreground", className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {label}
      {overdue && ", past target"}
    </span>
  )
}
