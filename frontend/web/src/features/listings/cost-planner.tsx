import { FileText, Minus, Plus } from "lucide-react"
import { useId, useState } from "react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PATHS } from "@/constants/app"
import { formatPeso, pluralize } from "@/lib/format"
import { cheapestUnit, costPlan } from "@/lib/move-in"
import type { Listing } from "@/types"
import { CostLine, CostLines } from "./cost-lines"
import { priceUnit } from "./listing-utils"

/** Itemised money for one room, so nothing is a surprise at the viewing. Each line says where its number comes from. */
export function CostPlanner({ listing, unitId, onUnit }: { listing: Listing; /** The room picked on the page, or none for the cheapest. */ unitId?: string; onUnit: (unitId: string) => void }) {
  const { terms, units } = listing
  const roomId = useId()
  const sharingId = useId()
  const [sharing, setSharing] = useState({ unitId, people: 1 })
  const unit = units.find((u) => u.id === unitId) ?? cheapestUnit(units)
  if (!unit) return <p className="text-body text-muted-foreground">The landlord hasn't added rooms or rent yet.</p>

  // Splitting the rent is worked out per room, so another room starts from one person again.
  const plan = costPlan(unit, terms, sharing.unitId === unit.id ? sharing.people : 1)
  const setPeople = (count: number) => setSharing({ unitId: unit.id, people: count })
  const { people } = plan.perPerson
  const perBed = unit.pricing === "per-bed"
  const canShare = !perBed && unit.capacity > 1

  return (
    <div className="space-y-4">
      {(units.length > 1 || canShare) && (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          {units.length > 1 && (
            <div className="w-full space-y-1.5 sm:w-72">
              <Label htmlFor={roomId}>Room or unit</Label>
              <Select
                value={unit.id}
                onValueChange={onUnit}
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
                <Button variant="outline" size="icon" className="pointer-coarse:size-11" aria-label="One fewer person" disabled={people <= 1} onClick={() => setPeople(people - 1)}>
                  <Minus aria-hidden="true" />
                </Button>
                <output className="min-w-5 text-center font-semibold tabular">{people}</output>
                <Button variant="outline" size="icon" className="pointer-coarse:size-11" aria-label="One more person" disabled={people >= unit.capacity} onClick={() => setPeople(people + 1)}>
                  <Plus aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <CostLines plan={plan} unit={unit} terms={terms}>
        <CostLine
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
        </CostLine>
      </CostLines>
      <Button variant="outline" className="pointer-coarse:h-11" asChild>
        <Link to={PATHS.listingSummary(listing.id, unitId)}>
          <FileText aria-hidden="true" />
          Summary for your family
        </Link>
      </Button>
    </div>
  )
}
