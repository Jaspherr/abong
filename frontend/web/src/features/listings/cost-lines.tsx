import type { ReactNode } from "react"
import { StatusBadge } from "@/components/common/status-badge"
import type { Tone } from "@/constants/status"
import { formatMonths, formatPeso } from "@/lib/format"
import type { CostSource, costPlan } from "@/lib/move-in"
import { cn } from "@/lib/utils"
import type { RentalTerms, RentalUnit } from "@/types"

const SOURCE: Record<CostSource, { label: string; tone: Tone }> = {
  confirmed: { label: "Confirmed", tone: "success" },
  estimated: { label: "Estimated", tone: "neutral" },
  ask: { label: "Ask the landlord", tone: "info" },
}

export function CostLine({ label, detail, source, strong, children }: { label: string; detail: string; source: CostSource; strong?: boolean; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 py-3.5">
      <dt className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn(strong && "font-semibold")}>{label}</span>
          <StatusBadge tone={SOURCE[source].tone}>{SOURCE[source].label}</StatusBadge>
        </span>
        <span className="mt-0.5 block text-meta text-muted-foreground">{detail}</span>
      </dt>
      <dd className={cn("text-right tabular", strong ? "font-display text-price" : "font-semibold")}>{children}</dd>
    </div>
  )
}

/** Itemised money for one room, each line saying where its number comes from. `children` adds lines at the end. */
export function CostLines({ plan, unit, terms, children }: { plan: ReturnType<typeof costPlan>; unit: Pick<RentalUnit, "pricing">; terms: RentalTerms; children?: ReactNode }) {
  const billsNote = terms.utilitiesIncluded ? "" : " Bills are extra."
  return (
    <>
      <dl className="divide-y divide-border border-y border-border">
        <CostLine label="Monthly rent" detail={unit.pricing === "per-bed" ? "Per person" : "For the whole unit"} source={plan.rent.source}>
          {formatPeso(plan.rent.amount)}
        </CostLine>
        <CostLine
          label="Advance"
          detail={terms.advanceMonths > 0 ? `${formatMonths(terms.advanceMonths)} of rent, covers your first month${terms.advanceMonths > 1 ? "s" : ""}` : "No advance needed"}
          source={plan.advance.source}
        >
          {plan.advance.amount ? formatPeso(plan.advance.amount) : "None"}
        </CostLine>
        <CostLine
          label="Deposit"
          detail={terms.depositMonths > 0 ? `${formatMonths(terms.depositMonths)} of rent, refundable when you move out` : "No deposit needed"}
          source={plan.deposit.source}
        >
          {plan.deposit.amount ? formatPeso(plan.deposit.amount) : "None"}
        </CostLine>
        <CostLine label="Utilities" detail={terms.utilitiesNote || (terms.utilitiesIncluded ? "Water and electricity are in the rent" : "Paid separately")} source={plan.utilities.source}>
          {terms.utilitiesIncluded ? "Included" : "Amount not stated"}
        </CostLine>
        <CostLine label="First payment" detail="Advance plus deposit, due on move-in day" source={plan.firstPayment.source} strong>
          {formatPeso(plan.firstPayment.amount)}
        </CostLine>
        <CostLine label="First three months" detail={`First payment, plus rent for the months the advance doesn't cover.${billsNote}`} source={plan.firstThreeMonths.source} strong>
          {formatPeso(plan.firstThreeMonths.amount)}
        </CostLine>
        {children}
      </dl>
      <p className="text-meta text-muted-foreground">
        Confirmed means the landlord stated it in this listing. Agree on the final amount with them, and pay only after your viewing and a written agreement.
      </p>
    </>
  )
}
