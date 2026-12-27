import { Minus, Plus } from "lucide-react"
import { useId, useState, type ReactNode } from "react"
import { StatusBadge } from "@/components/common/status-badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Tone } from "@/constants/status"
import { formatMonths, formatPeso, pluralize } from "@/lib/format"
import { cheapestUnit, costPlan, type CostSource } from "@/lib/move-in"
import { cn } from "@/lib/utils"
import type { Listing } from "@/types"
import { priceUnit } from "./listing-utils"

const SOURCE: Record<CostSource, { label: string; tone: Tone }> = {
  confirmed: { label: "Confirmed", tone: "success" },
  estimated: { label: "Estimated", tone: "neutral" },
  ask: { label: "Ask the landlord", tone: "info" },
}

function Line({ label, detail, source, strong, children }: { label: string; detail: string; source: CostSource; strong?: boolean; children: ReactNode }) {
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

/** Itemised money for one room, so nothing is a surprise at the viewing. Each line says where its number comes from. */
export function CostPlanner({ listing }: { listing: Listing }) {
  const { terms, units } = listing
  const roomId = useId()
  const sharingId = useId()
  const [unitId, setUnitId] = useState(() => cheapestUnit(units)?.id)
  const [sharing, setSharing] = useState(1)
  const unit = units.find((u) => u.id === unitId) ?? cheapestUnit(units)
  if (!unit) return <p className="text-body text-muted-foreground">The landlord hasn't added rooms or rent yet.</p>

  const plan = costPlan(unit, terms, sharing)
  const { people } = plan.perPerson
  const perBed = unit.pricing === "per-bed"
  const canShare = !perBed && unit.capacity > 1
  const billsNote = terms.utilitiesIncluded ? "" : " Bills are extra."

  return (
    <div className="space-y-4">
      {(units.length > 1 || canShare) && (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          {units.length > 1 && (
            <div className="w-full space-y-1.5 sm:w-72">
              <Label htmlFor={roomId}>Room or unit</Label>
              <Select
                value={unit.id}
                onValueChange={(id) => {
                  setUnitId(id)
                  setSharing(1)
                }}
              >
                <SelectTrigger id={roomId} className="w-full pointer-coarse:data-[size=default]:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {units.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}, {formatPeso(u.monthlyRent)} {priceUnit(u.pricing)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {canShare && (
            <div role="group" aria-labelledby={sharingId} className="space-y-1.5">
              <span id={sharingId} className="block text-sm leading-none font-medium">
                People sharing the cost
              </span>
              <div className="flex items-center gap-3">
                <Button variant="outline" size="icon" className="pointer-coarse:size-11" aria-label="One fewer person" disabled={people <= 1} onClick={() => setSharing(people - 1)}>
                  <Minus aria-hidden="true" />
                </Button>
                <output className="min-w-5 text-center font-semibold tabular">{people}</output>
                <Button variant="outline" size="icon" className="pointer-coarse:size-11" aria-label="One more person" disabled={people >= unit.capacity} onClick={() => setSharing(people + 1)}>
                  <Plus aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <dl className="divide-y divide-border border-y border-border">
        <Line label="Monthly rent" detail={perBed ? "Per person" : "For the whole unit"} source={plan.rent.source}>
          {formatPeso(plan.rent.amount)}
        </Line>
        <Line
          label="Advance"
          detail={terms.advanceMonths > 0 ? `${formatMonths(terms.advanceMonths)} of rent, covers your first month${terms.advanceMonths > 1 ? "s" : ""}` : "No advance needed"}
          source={plan.advance.source}
        >
          {plan.advance.amount ? formatPeso(plan.advance.amount) : "None"}
        </Line>
        <Line
          label="Deposit"
          detail={terms.depositMonths > 0 ? `${formatMonths(terms.depositMonths)} of rent, refundable when you move out` : "No deposit needed"}
          source={plan.deposit.source}
        >
          {plan.deposit.amount ? formatPeso(plan.deposit.amount) : "None"}
        </Line>
        <Line label="Utilities" detail={terms.utilitiesNote || (terms.utilitiesIncluded ? "Water and electricity are in the rent" : "Paid separately")} source={plan.utilities.source}>
          {terms.utilitiesIncluded ? "Included" : "Amount not stated"}
        </Line>
        <Line label="First payment" detail="Advance plus deposit, due on move-in day" source={plan.firstPayment.source} strong>
          {formatPeso(plan.firstPayment.amount)}
        </Line>
        <Line label="First three months" detail={`First payment, plus rent for the months the advance doesn't cover.${billsNote}`} source={plan.firstThreeMonths.source} strong>
          {formatPeso(plan.firstThreeMonths.amount)}
        </Line>
        <Line
          label="Cost per person"
          detail={
            perBed
              ? `This room is priced per person. First payment ${formatPeso(plan.perPerson.firstPayment)}`
              : `Split between ${pluralize(people, "person", "people")}. First payment ${formatPeso(plan.perPerson.firstPayment)} each`
          }
          source={plan.perPerson.source}
          strong
        >
          {formatPeso(plan.perPerson.monthly)}
          <span className="block font-sans text-caption font-normal text-muted-foreground">a month</span>
        </Line>
      </dl>
      <p className="text-meta text-muted-foreground">
        Confirmed means the landlord stated it in this listing. Agree on the final amount with them, and pay only after your viewing and a written agreement.
      </p>
    </div>
  )
}
