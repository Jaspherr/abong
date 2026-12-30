import { formatPeso } from "@/lib/format"
import { cn } from "@/lib/utils"

/**
 * An amount set in the Funnel fonts. Neither has a peso sign, so this one is drawn from the font's
 * own P and two bars. Screen readers, and anything that copies the text, get the real "₱2,500".
 */
export function Peso({ amount, orMore, className }: { amount: number; /** The top of a range, where there's no limit. */ orMore?: boolean; className?: string }) {
  return (
    <span className={cn("l-peso", className)}>
      <span className="sr-only">₱</span>
      <i aria-hidden="true" />
      {formatPeso(amount).slice(1)}
      {orMore && "+"}
    </span>
  )
}
