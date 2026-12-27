import type { ReactNode } from "react"
import { PageHeader } from "@/components/common/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** Admin pages lead with the task and one number that says how much of it is left. */
export function AdminPageHeader({
  title,
  description,
  metric,
}: {
  title: string
  description: ReactNode
  metric?: ReactNode
}) {
  return <PageHeader title={title} description={description} actions={metric} className="border-b border-border pb-5" />
}

export function HeaderMetric({
  value,
  label,
  detail,
  loading,
  hasDetail = false,
}: {
  value: string
  label: string
  detail?: string
  loading?: boolean
  /** Whether a detail line is coming once it has loaded. */
  hasDetail?: boolean
}) {
  return (
    <div className={cn("flex min-w-0 flex-wrap items-baseline gap-x-2 sm:flex-col sm:items-end sm:gap-0.5 sm:text-right", hasDetail && "sm:min-w-48")} aria-live="polite">
      <span className="font-display text-metric">{loading ? <Skeleton className="inline-block h-[0.7em] w-12 rounded-md" /> : value}</span>
      <span className="text-meta font-medium">{label}</span>
      {/* The line's space is held while loading, so nothing around it moves when it fills in. */}
      {(detail || (loading && hasDetail)) && <span className="w-full text-caption text-muted-foreground">{detail ?? "\u00a0"}</span>}
    </div>
  )
}
