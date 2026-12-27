import { addMonths } from "date-fns"
import { FileText } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import { PATHS } from "@/constants/app"
import { VISITOR_POLICIES } from "@/constants/listing"
import { fullAddress } from "@/features/listings/listing-utils"
import { formatDate, formatMonths, formatPeso } from "@/lib/format"
import type { RentalWithContext } from "@/services"
import type { Listing } from "@/types"

const NOT_STATED = <span className="text-muted-foreground">Not stated</span>

/** What the listing says about the place someone lives in: money first, then the rules they live by. */
export function HomeFacts({ rental, home }: { rental: RentalWithContext; home: Listing }) {
  const { terms, rules } = home
  const unit = home.units.find((u) => u.id === rental.unitId)
  const per = (basis: Listing["pricingBasis"]) => (basis === "per-bed" ? "per person, monthly" : "a month")
  const rent = unit
    ? `${formatPeso(unit.monthlyRent)} ${per(unit.pricing)}`
    : home.priceTo > home.priceFrom
      ? `${formatPeso(home.priceFrom)} to ${formatPeso(home.priceTo)}, depending on the room`
      : `${formatPeso(home.priceFrom)} ${per(home.pricingBasis)}`
  const deposit = terms.depositMonths
    ? `${formatMonths(terms.depositMonths)} of rent${unit ? `, ${formatPeso(unit.monthlyRent * terms.depositMonths)}` : ""}. Refundable when you move out`
    : "None"

  const facts: [string, ReactNode][] = [
    ["Address", fullAddress(home)],
    ["Rent", rent],
    ["Bills", terms.utilitiesNote || (terms.utilitiesIncluded ? "Water and electricity are in the rent" : "Paid separately")],
    ["Deposit", deposit],
    ["Minimum stay", `${formatMonths(terms.minimumStayMonths)}, until ${formatDate(addMonths(rental.startDate, terms.minimumStayMonths), "MMMM d, yyyy")}`],
    ["Curfew", rules.curfew ?? (rules.curfew === null ? "No curfew" : NOT_STATED)],
    ["Visitors", VISITOR_POLICIES[rules.visitors]],
  ]

  return (
    <div className="space-y-4 border-t border-border pt-4">
      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-meta sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-caption text-muted-foreground">{label}</dt>
            <dd className="font-medium break-words tabular">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-caption text-muted-foreground">From the listing as it is today. Your signed agreement is what counts.</p>
    </div>
  )
}

/** The one-page summary of the place someone lives in. A listing that isn't public has none. */
export function HomeSummaryLink({ rental }: { rental: RentalWithContext }) {
  if (!rental.home || !rental.listingPublic) return null
  return (
    <Button size="sm" variant="outline" className="pointer-coarse:h-11" asChild>
      <Link to={PATHS.listingSummary(rental.listingId, rental.unitId)}>
        <FileText aria-hidden="true" />
        Summary for your family
      </Link>
    </Button>
  )
}
