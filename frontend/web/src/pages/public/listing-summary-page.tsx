import { ArrowLeft, Printer, SearchX, Share2 } from "lucide-react"
import type { ReactNode } from "react"
import { Link, useParams, useSearchParams } from "react-router"
import { AvailabilityConfirmed } from "@/components/common/trust-badges"
import { DetailSkeleton } from "@/components/feedback/skeletons"
import { EmptyState, ErrorState } from "@/components/feedback/states"
import { Button } from "@/components/ui/button"
import { BRAND, DEMO_MODE, PATHS } from "@/constants/app"
import { ARRANGEMENTS, GENDER_POLICIES } from "@/constants/listing"
import { CostLines } from "@/features/listings/cost-lines"
import { ListingCover } from "@/features/listings/listing-cover"
import { FloodStatement, HouseRules, NearbyList, VerificationList } from "@/features/listings/listing-details"
import { fullAddress, slotsLine, typeLabel, unitStatus } from "@/features/listings/listing-utils"
import { useListing, useNearbyPlaces } from "@/features/listings/queries"
import { SamplePhotoLabel } from "@/features/listings/sample-photo-label"
import { shareListing } from "@/features/listings/share-listing"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { coverPhoto } from "@/lib/cover"
import { formatDate, formatMonths, pluralize, todayIso } from "@/lib/format"
import { cheapestUnit, costPlan } from "@/lib/move-in"

const BEFORE_PAYING = [
  "Visit the room, or send someone you trust. Don't pay a reservation fee before that.",
  "Ask to see the landlord's ID and proof that they own or manage the place.",
  "Sign a written agreement that states the rent, deposit and when the deposit comes back.",
  "Pay on move-in day, and get a receipt for every payment.",
]

function SummarySection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4 border-t border-border py-7 print:break-inside-avoid print:py-4">
      <h2 id={id} className="type-subsection">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** What a parent or guardian asks about a place, on one page to print or send. */
function ListingSummaryPage() {
  const { id = "" } = useParams()
  const [params] = useSearchParams()
  const { data: listing, isPending, isError, error, refetch } = useListing(id)
  const nearby = useNearbyPlaces(id)
  useDocumentTitle(listing && `Summary of ${listing.name}`)

  if (isPending || nearby.isPending) return <DetailSkeleton />
  if (isError) {
    return (
      <div className="container-page py-16">
        {(error as { code?: string }).code === "not-found" ? (
          <EmptyState
            icon={SearchX}
            headingLevel="h1"
            title="This listing isn't available"
            description="It may have been rented out or taken down by the landlord."
            action={
              <Button asChild>
                <Link to={PATHS.search}>Browse other places</Link>
              </Button>
            }
          />
        ) : (
          <ErrorState onRetry={() => refetch()} />
        )}
      </div>
    )
  }

  const { terms, landlord } = listing
  const unit = listing.units.find((u) => u.id === params.get("room")) ?? cheapestUnit(listing.units)
  const cover = coverPhoto(listing)

  return (
    <article className="container-page max-w-3xl py-6 sm:py-10 print:max-w-none print:p-0 print:[print-color-adjust:exact]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={PATHS.listing(listing.id)} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to the listing
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="pointer-coarse:h-11" onClick={() => shareListing({ name: `Summary of ${listing.name}` })}>
            <Share2 aria-hidden="true" />
            Share
          </Button>
          <Button className="pointer-coarse:h-11" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            Print or save as PDF
          </Button>
        </div>
      </div>

      <header className="grid grid-cols-1 gap-5 pb-7 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-start print:grid-cols-[minmax(0,1fr)_10rem] print:pb-5">
        <div className="min-w-0 space-y-2">
          <p className="text-meta font-medium text-muted-foreground">A summary for your family</p>
          <h1 className="type-page-title break-words">{listing.name}</h1>
          <p className="text-lead text-muted-foreground">{listing.tagline}</p>
          <p className="text-body">
            {typeLabel(listing)}, {GENDER_POLICIES[listing.genderPolicy].toLowerCase()}. {slotsLine(listing)}.
          </p>
          <AvailabilityConfirmed at={listing.availabilityConfirmedAt} className="text-meta" />
        </div>
        <div className="relative">
          <ListingCover listing={listing} alt={listing.name} sizes="(min-width: 640px) 224px, 92vw" className="aspect-[4/3] rounded-xl" />
          <SamplePhotoLabel photo={cover} className="absolute bottom-2 left-2" />
        </div>
      </header>

      <SummarySection id="where-title" title="Where it is">
        <p className="text-body">{fullAddress(listing)}</p>
        {!listing.exactLocation && <p className="text-meta text-muted-foreground">The street is shown once a viewing is confirmed, so the distances below are rounded.</p>}
        {nearby.data && <NearbyList places={nearby.data.slice(0, 4)} exact={listing.exactLocation} />}
        <FloodStatement listing={listing} />
      </SummarySection>

      <SummarySection id="cost-title" title="What it costs">
        {unit ? (
          <>
            <p className="text-body">
              <span className="font-semibold">{unit.name}</span>: {ARRANGEMENTS[unit.arrangement].toLowerCase()} for {pluralize(unit.capacity, "person", "people")}, {unit.privateCr ? "private CR" : "shared CR"},{" "}
              {unit.aircon ? "aircon" : "electric fan"}. {unitStatus(unit).text}.
            </p>
            <CostLines plan={costPlan(unit, terms)} unit={unit} terms={terms} />
            <p className="text-body">Minimum stay: {formatMonths(terms.minimumStayMonths)}.</p>
          </>
        ) : (
          <p className="text-body text-muted-foreground">The landlord hasn't added rooms or rent yet.</p>
        )}
      </SummarySection>

      <SummarySection id="rules-title" title="House rules">
        <HouseRules listing={listing} />
      </SummarySection>

      <SummarySection id="landlord-title" title="The landlord">
        <p className="text-body">
          <span className="font-semibold">{landlord.displayName}</span>, on {BRAND.name} since {formatDate(landlord.memberSince, "MMMM yyyy")}
        </p>
        <VerificationList verifications={landlord.verifications} />
      </SummarySection>

      <SummarySection id="paying-title" title="Before anyone pays">
        <ul className="list-disc space-y-2 pl-5 text-body">
          {BEFORE_PAYING.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <p className="text-meta print:hidden">
          <Link to="/safety" className="font-medium text-primary underline underline-offset-4">
            More on renting safely
          </Link>
        </p>
      </SummarySection>

      <footer className="space-y-1 border-t border-border pt-5 text-meta text-muted-foreground">
        <p>
          Made on {formatDate(todayIso(), "MMMM d, yyyy")}. Rent and open beds can change. The current listing: <span className="break-all">{window.location.origin + PATHS.listing(listing.id)}</span>
        </p>
        {DEMO_MODE && <p>This is a demo of {BRAND.name}. The listing, the landlord and the checks shown are fictional.</p>}
      </footer>
    </article>
  )
}

export { ListingSummaryPage as Component }
