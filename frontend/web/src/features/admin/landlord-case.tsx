import { useQuery } from "@tanstack/react-query"
import { ArrowUpRight } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link } from "react-router"
import { MetaBadge } from "@/components/common/status-badge"
import { ErrorState } from "@/components/feedback/states"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { PATHS } from "@/constants/app"
import { ACCOUNT_STATUS, LISTING_STATUS, REPORT_REASONS, REPORT_STATUS, VERIFICATION_STATUS, VERIFICATION_TYPES } from "@/constants/status"
import { PersonAvatar } from "@/features/profile/person-avatar"
import { formatDate, pluralize } from "@/lib/format"
import { qk } from "@/lib/query"
import { adminService, places, type LandlordCase as Case } from "@/services"
import { DecisionHistory } from "./decision-history"
import { FactList } from "./review-split"
import { VerificationChecks } from "./verification-checks"

const linkClass = "font-medium underline-offset-4 underline decoration-transparent transition-colors hover:text-primary hover:decoration-current focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

function CaseSection({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-border pt-5">
      <h3 className="font-sans text-sm font-semibold">
        {title}
        {count !== undefined && ` (${count})`}
      </h3>
      {children}
    </section>
  )
}

/** A record with its status, linking to the queue where it can be decided. */
function CaseRow({ to, title, detail, badge, onOpen }: { to: string; title: string; detail?: string; badge: ReactNode; onOpen: () => void }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 py-2.5 text-sm first:pt-0 last:pb-0">
      <div className="min-w-0">
        <Link to={to} onClick={onOpen} className={linkClass}>
          {title}
        </Link>
        {detail && <p className="text-meta text-muted-foreground">{detail}</p>}
      </div>
      {badge}
    </li>
  )
}

function CaseBody({ data, onOpen }: { data: Case; onOpen: () => void }) {
  const { profile, user, properties, checks, reports, disputedStays } = data
  const shared = properties.filter((p) => p.sharedPhotos > 0)

  return (
    <div className="space-y-6 p-4 pt-0 sm:p-5 sm:pt-0">
      <FactList>
        <dt>Account</dt>
        <dd>
          <MetaBadge meta={ACCOUNT_STATUS[user.status]} />
          {user.statusReason && <p className="mt-1 text-muted-foreground">{user.statusReason}</p>}
        </dd>
        <dt>Email</dt>
        <dd className="break-words">{user.email}</dd>
        <dt>Mobile</dt>
        <dd>{user.phone}</dd>
        <dt>Joined</dt>
        <dd>{formatDate(user.joinedAt)}</dd>
      </FactList>
      <Button variant="outline" size="sm" className="pointer-coarse:h-11" asChild>
        <Link to={PATHS.landlordProfile(profile.id)}>
          Public profile
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </Button>

      <CaseSection title="Verification">
        <VerificationChecks verifications={profile.verifications} />
        {checks.length > 0 && (
          <ul className="divide-y divide-border">
            {checks.map((check) => (
              <CaseRow
                key={check.id}
                to={`${PATHS.admin.verifications}?review=${check.id}`}
                onOpen={onOpen}
                title={`${VERIFICATION_TYPES[check.type].label} check`}
                detail={`Sent ${formatDate(check.submittedAt)}`}
                badge={<MetaBadge meta={VERIFICATION_STATUS[check.status]} />}
              />
            ))}
          </ul>
        )}
      </CaseSection>

      <CaseSection title="Properties" count={properties.length}>
        {properties.length === 0 ? (
          <p className="text-sm text-muted-foreground">No properties added yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {properties.map((p) => (
              <CaseRow
                key={p.id}
                to={`${PATHS.admin.listings}?review=${p.id}`}
                onOpen={onOpen}
                title={p.name}
                detail={p.municipality}
                badge={<MetaBadge meta={LISTING_STATUS[p.status]} />}
              />
            ))}
          </ul>
        )}
        {shared.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Photos also used by another landlord: {shared.map((p) => `${p.name} (${pluralize(p.sharedPhotos, "photo")})`).join(", ")}.
          </p>
        )}
      </CaseSection>

      <CaseSection title="Reports" count={reports.length}>
        {reports.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reports on any of their listings.</p>
        ) : (
          <ul className="divide-y divide-border">
            {reports.map((r) => (
              <CaseRow
                key={r.id}
                to={`${PATHS.admin.reports}?review=${r.id}`}
                onOpen={onOpen}
                title={REPORT_REASONS[r.reason].label}
                detail={`${r.listingName}, ${formatDate(r.createdAt)}`}
                badge={<MetaBadge meta={REPORT_STATUS[r.status]} />}
              />
            ))}
          </ul>
        )}
        {disputedStays > 0 && (
          <p className="text-sm">
            <Link to={PATHS.admin.reviews} onClick={onOpen} className={linkClass}>
              {pluralize(disputedStays, "disputed stay")}
            </Link>
          </p>
        )}
      </CaseSection>

      <DecisionHistory title="Decisions" targetIds={data.recordIds} showTargets empty="No decisions recorded about this landlord yet." />
    </div>
  )
}

/** Everything on record about one landlord, opened from wherever their name comes up in admin work. */
export function LandlordCase({ landlordId, name, children }: { landlordId: string; name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { data, isError, refetch } = useQuery({
    queryKey: qk.admin.landlordCase(landlordId),
    queryFn: () => adminService.getLandlordCase(landlordId),
    enabled: open,
  })

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <div className="flex items-center gap-3 p-4 pr-14 sm:p-5 sm:pr-14">
          {data && <PersonAvatar userId={data.user.id} name={name} />}
          <div className="min-w-0">
            <SheetTitle className="type-subsection break-words">{name}</SheetTitle>
            <SheetDescription className="text-meta">
              {data ? [data.profile.businessName, places.municipalityName(data.profile.municipalityId)].filter(Boolean).join(", ") : "Landlord case"}
            </SheetDescription>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : data ? (
            <CaseBody data={data} onOpen={() => setOpen(false)} />
          ) : (
            <Skeleton className="m-4 mt-0 h-96" aria-label="Loading the landlord's records" />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
