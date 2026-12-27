import {
  BadgeCheck,
  Circle,
  Clock,
  Cigarette,
  CookingPot,
  GraduationCap,
  Hospital,
  Landmark,
  MessageSquare,
  PawPrint,
  ShoppingBag,
  Store,
  Bus,
  Users,
  type LucideIcon,
} from "lucide-react"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Link } from "react-router"
import { PersonAvatar } from "@/features/profile/person-avatar"
import { StatusBadge } from "@/components/common/status-badge"
import { Button } from "@/components/ui/button"
import { PATHS } from "@/constants/app"
import { AMENITIES, ARRANGEMENTS, VISITOR_POLICIES } from "@/constants/listing"
import { VERIFICATION_STATUS, VERIFICATION_TYPES } from "@/constants/status"
import { InquiryDialog } from "@/features/inquiries/inquiry-dialog"
import { LandlordRatingLine } from "@/features/reviews/listing-reviews"
import { ResponseFacts } from "@/features/reviews/reputation-summary"
import { formatDate, formatMonths, formatPeso } from "@/lib/format"
import { qk } from "@/lib/query"
import { cn } from "@/lib/utils"
import { reviewsService } from "@/services"
import type { Landmark as LandmarkType, Listing, RentalUnit, VerificationType } from "@/types"
import { floodAnswers } from "@/lib/flood"
import { curfewLabel } from "@/lib/house-rules"
import { moveInEstimate } from "@/lib/move-in"
import { BedDiagram } from "./bed-diagram"
import { amenityPreview, distanceText, priceUnit, slotsLine, unitStatus } from "./listing-utils"

export function DetailSection({ id, title, children, className }: { id?: string; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className={cn("scroll-mt-24 border-t border-border py-8 first:border-t-0 first:pt-0 xl:grid xl:grid-cols-[10rem_minmax(0,1fr)] xl:gap-8", className)}
    >
      <h2 id={id ? `${id}-title` : undefined} className="mb-5 type-subsection xl:mb-0 xl:text-lg xl:leading-tight">
        {title}
      </h2>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

/** The money and commitment facts renters compare first. */
export function KeyFacts({ listing }: { listing: Listing }) {
  const { terms } = listing
  const moveIn = moveInEstimate(listing)
  const bases = new Set(listing.units.map((u) => u.pricing))
  const rentNote = bases.size > 1 ? "per person or per unit, by room" : listing.pricingBasis === "per-bed" ? "per person" : "per unit"
  const facts = [
    { label: "Monthly rent", value: listing.priceTo > listing.priceFrom ? `${formatPeso(listing.priceFrom)} – ${formatPeso(listing.priceTo)}` : formatPeso(listing.priceFrom), note: rentNote },
    { label: "Move-in cost", value: `${listing.priceTo > listing.priceFrom ? "from " : ""}${formatPeso(moveIn.total)}`, note: "estimated, see costs below" },
    { label: "Minimum stay", value: formatMonths(terms.minimumStayMonths), note: terms.minimumStayMonths === 5 ? "one semester" : undefined },
    { label: "Utilities", value: terms.utilitiesIncluded ? "Included" : "Not all included", note: terms.utilitiesIncluded ? "in the monthly rent" : "details in costs below" },
  ]
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-border py-5 sm:grid-cols-4">
      {facts.map((fact) => (
        <div key={fact.label} className="min-w-0 space-y-1">
          <dt className="text-xs text-muted-foreground">{fact.label}</dt>
          <dd className="font-display text-xl leading-tight">{fact.value}</dd>
          {fact.note && <dd className="text-xs text-muted-foreground">{fact.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

function UnitRow({ unit, listing, active, onActive }: { unit: RentalUnit; listing: Listing; active: boolean; onActive: (active: boolean) => void }) {
  const status = unitStatus(unit)

  return (
    <li
      data-active={active}
      onPointerEnter={() => onActive(true)}
      onPointerLeave={() => onActive(false)}
      onFocus={() => onActive(true)}
      onBlur={() => onActive(false)}
      className={cn("-mx-3 flex flex-col gap-3 rounded-lg px-3 py-4 transition-colors sm:flex-row sm:items-center sm:gap-6", active && "bg-secondary")}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 font-semibold">{unit.name}</h3>
          <StatusBadge tone={status.tone}>{status.text}</StatusBadge>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted-foreground">
          <li>
            {ARRANGEMENTS[unit.arrangement]}, {unit.capacity} {unit.capacity === 1 ? "person" : "people"}
          </li>
          <li>{unit.privateCr ? "Private CR" : "Shared CR"}</li>
          <li>{unit.aircon ? "Aircon" : "Electric fan"}</li>
          {unit.floorAreaSqm && <li>{unit.floorAreaSqm} sqm</li>}
        </ul>
      </div>
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <p className="tabular">
          <span className="font-semibold">{formatPeso(unit.monthlyRent)}</span>
          <span className="text-sm text-muted-foreground"> {priceUnit(unit.pricing)}</span>
        </p>
        <InquiryDialog listing={listing} unitId={unit.id}>
          <Button variant="outline" size="sm" disabled={unit.status === "occupied"}>
            <MessageSquare aria-hidden="true" />
            Ask
            <span className="sr-only"> about {unit.name}</span>
          </Button>
        </InquiryDialog>
      </div>
    </li>
  )
}

/** Rooms and rent, under a diagram of their beds. Pointing at a room in either one marks it in both. */
export function UnitsList({ listing, picked, onPick }: { listing: Listing; picked?: string; onPick: (unitId: string | undefined) => void }) {
  const [pointed, setPointed] = useState<string>()
  const active = pointed ?? picked
  const setActive = (id: string) => (on: boolean) => setPointed((current) => (on ? id : current === id ? undefined : current))
  const perBed = listing.units.some((unit) => unit.pricing === "per-bed")
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">
        {slotsLine(listing)}.{perBed && " A slot is one bed in a shared room, or one whole room or unit."}
      </p>
      <BedDiagram listing={listing} active={active} onActive={setActive} picked={picked} onPick={onPick} />
      <ul aria-label="Rooms and rent" className="mt-4 divide-y divide-border">
        {listing.units.map((unit) => (
          <UnitRow key={unit.id} unit={unit} listing={listing} active={unit.id === active} onActive={setActive(unit.id)} />
        ))}
      </ul>
    </div>
  )
}

export function AmenityGrid({ listing }: { listing: Listing }) {
  // Utilities are a payment term, shown with the costs, so a stray amenity tag can't contradict them.
  const ids = [...new Set([...amenityPreview(listing, 20), ...listing.amenities])].filter((id) => id !== "utilities-included")
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-3.5 sm:grid-cols-3">
      {ids.map((id) => {
        const { icon: Icon, label } = AMENITIES[id]
        return (
          <li key={id} className="flex items-center gap-3 text-body">
            <Icon className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            {label}
          </li>
        )
      })}
    </ul>
  )
}

export function HouseRules({ listing }: { listing: Listing }) {
  const { rules } = listing
  const items: Array<{ icon: LucideIcon; label: string; detail?: string }> = [
    { icon: Clock, label: curfewLabel(rules.curfew) },
    { icon: Users, label: VISITOR_POLICIES[rules.visitors] },
    { icon: CookingPot, label: rules.cooking ? "Cooking allowed" : "No cooking in rooms" },
    { icon: PawPrint, label: rules.pets ? "Pets allowed" : "No pets" },
    { icon: Cigarette, label: rules.smoking ? "Smoking area available" : "No smoking" },
  ]
  return (
    <div className="space-y-4">
      <ul className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
        {items.map(({ icon: Icon, label, detail }) => (
          <li key={label} className="flex gap-3 text-body">
            <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>
              {label}
              {detail && <span className="block text-sm text-muted-foreground">{detail}</span>}
            </span>
          </li>
        ))}
      </ul>
      {rules.notes.length > 0 && (
        <ul className="list-disc space-y-1 border-t border-border pt-3 pl-5 text-sm text-muted-foreground">
          {rules.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Flooding and floor level come from the landlord alone, so the wording says whose word it is. */
export function FloodStatement({ listing }: { listing: Listing }) {
  const { street, floor } = floodAnswers(listing.flood)
  const stated = Boolean(listing.flood?.street || listing.flood?.floor)
  return (
    <div className="rounded-xl border border-border p-4">
      <h3 className="text-sm font-semibold">Flooding and floor level</h3>
      <p className="mt-0.5 text-meta text-muted-foreground">
        {stated ? "The landlord says. Abong hasn't checked this, so ask neighbours too." : "The landlord hasn't said. Ask before you decide."}
      </p>
      <dl className="mt-3 grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Street outside</dt>
        <dd className="font-medium">{street}</dd>
        <dt className="text-muted-foreground">Rooms are on</dt>
        <dd className="font-medium">{floor}</dd>
      </dl>
    </div>
  )
}

const PLACE_ICONS: Record<LandmarkType["kind"] | "university", LucideIcon> = {
  university: GraduationCap,
  hospital: Hospital,
  mall: ShoppingBag,
  transport: Bus,
  government: Landmark,
  market: Store,
  plaza: Landmark,
}

export function NearbyList({
  places,
  exact,
}: {
  places: Array<{ id: string; name: string; kind: keyof typeof PLACE_ICONS; distanceKm: number; walkMinutes: number }>
  /** Whether this viewer sees the exact address. Distances are rounded when they don't. */
  exact: boolean
}) {
  if (!places.length) return <p className="text-sm text-muted-foreground">No mapped schools or landmarks within 4 km.</p>
  return (
    <ul className="divide-y divide-border">
      {places.map((p) => {
        const Icon = PLACE_ICONS[p.kind]
        return (
          <li key={p.id} className="flex items-center gap-3 py-2.5 text-body">
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="flex-1">{p.name}</span>
            <span className="text-sm text-muted-foreground tabular">
              {distanceText(p.distanceKm, exact)}
              {p.distanceKm <= 2.5 && <span className="hidden sm:inline">, ~{p.walkMinutes} min walk</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/** What was checked about a landlord, one line each; only a completed check gets the mark. */
export function VerificationList({ verifications }: { verifications: Listing["landlord"]["verifications"] }) {
  return (
    <ul className="space-y-1.5 text-sm" aria-label="Verification">
      {(Object.keys(verifications) as VerificationType[]).map((type) => {
        const status = verifications[type]
        const done = status === "verified"
        const Icon = done ? BadgeCheck : Circle
        return (
          <li key={type} className="flex items-center gap-2">
            <Icon className={cn("size-4 shrink-0", done ? "text-primary" : "text-muted-foreground/60")} aria-hidden="true" />
            <span className={done ? undefined : "text-muted-foreground"}>
              {VERIFICATION_TYPES[type].label} {VERIFICATION_STATUS[status].label.toLowerCase()}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function LandlordCard({ listing }: { listing: Listing }) {
  const { landlord } = listing
  const reviews = useQuery({ queryKey: qk.landlordReviews(landlord.id), queryFn: () => reviewsService.listForLandlord(landlord.id) })
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
      <div className="flex items-center gap-3 sm:w-64 sm:shrink-0">
        <PersonAvatar userId={landlord.userId} name={landlord.displayName} className="size-14 text-lg" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{landlord.displayName}</p>
          <p className="text-sm text-muted-foreground">On Abong since {formatDate(landlord.memberSince, "MMMM yyyy")}</p>
        </div>
      </div>
      <div className="flex-1 space-y-4">
        <ResponseFacts stats={landlord.response} />
        {reviews.data && <LandlordRatingLine summary={reviews.data.summary} landlordId={landlord.id} />}
        <VerificationList verifications={landlord.verifications} />
        <Button variant="outline" size="sm" asChild>
          <Link to={PATHS.landlordProfile(landlord.id)}>View landlord profile</Link>
        </Button>
      </div>
    </div>
  )
}
