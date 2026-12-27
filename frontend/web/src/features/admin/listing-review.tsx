import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ExternalLink, Loader2 } from "lucide-react"
import { Link } from "react-router"
import { toast } from "sonner"
import { Photo } from "@/components/common/photo"
import { MetaBadge } from "@/components/common/status-badge"
import { ErrorState } from "@/components/feedback/states"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { PATHS } from "@/constants/app"
import {
  DECISION_NOTE_MIN,
  LISTING_STATUS,
  MODERATION_ACTIONS,
  MODERATION_NEEDS_NOTE,
  REPORT_REASONS,
  REPORT_STATUS,
} from "@/constants/status"
import { fullAddress, priceUnitLong, slotsLine, typeLabel } from "@/features/listings/listing-utils"
import { SamplePhotoLabel } from "@/features/listings/sample-photo-label"
import { formatMonths, formatPeso, formatRelative, pluralize } from "@/lib/format"
import { qk } from "@/lib/query"
import { adminService } from "@/services"
import type { ListingStatus, ModerationAction } from "@/types"
import { decisionError } from "./decision-error"
import { DecisionHistory } from "./decision-history"
import { LandlordCase } from "./landlord-case"
import { NoteStep } from "./note-step"
import { PhotoUses } from "./photo-uses"
import { DecisionBar, FactList } from "./review-split"
import { useNoteStep } from "./use-note-step"
import { VerificationChecks } from "./verification-checks"
import { Waiting } from "./waiting"

const ACTION_LABEL: Record<ModerationAction, string> = {
  approve: "Approve",
  "request-changes": "Request changes",
  reject: "Reject",
  suspend: "Suspend",
  archive: "Archive",
}

/** The last button of a decision that asks for a note, where the short label could mean the first step again. */
const CONFIRM_LABEL: Partial<Record<ModerationAction, string>> = {
  reject: "Reject listing",
  suspend: "Suspend listing",
}

const ACTION_TOAST: Record<ModerationAction, string> = {
  approve: "Listing approved and live",
  "request-changes": "Sent back to landlord for changes",
  reject: "Listing rejected",
  suspend: "Listing suspended",
  archive: "Listing archived",
}

const NO_ACTIONS_HELP: Partial<Record<ListingStatus, string>> = {
  draft: "The landlord hasn't submitted this listing yet, so there's nothing to decide.",
  archived: "This listing was archived. The landlord can restore it as a draft and resubmit.",
}

export function ListingReview({ listingId, onDecided }: { listingId: string; onDecided: () => void }) {
  const client = useQueryClient()
  const { asking, ask, close, cancel, actions: actionsRef } = useNoteStep<ModerationAction>()
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: qk.admin.review(listingId),
    queryFn: () => adminService.getListingForReview(listingId),
  })

  const moderate = useMutation({
    mutationFn: ({ action, note }: { action: ModerationAction; note?: string }) => adminService.moderate(listingId, action, note),
    onSuccess: async (_status, { action }) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["admin"] }),
        client.invalidateQueries({ queryKey: ["listings"] }),
        client.invalidateQueries({ queryKey: ["properties"] }),
        client.invalidateQueries({ queryKey: ["places"] }),
      ])
      toast.success(ACTION_TOAST[action])
      close()
      onDecided()
    },
    onError: (error) => toast.error(decisionError(error)),
  })

  const run = (action: ModerationAction) => (MODERATION_NEEDS_NOTE.includes(action) ? ask(action) : moderate.mutate({ action }))

  if (isError) return <ErrorState onRetry={() => refetch()} />
  if (isPending) return <Skeleton className="m-4 h-96" />

  const { listing, reports, landlordHidden, photoUses } = data
  const actions = MODERATION_ACTIONS[listing.status]

  return (
    <>
      <div className="space-y-6 p-4 sm:p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="type-subsection">{listing.name}</h2>
            <p className="text-meta text-muted-foreground">
              {typeLabel(listing)} by {listing.landlord.displayName}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <MetaBadge meta={LISTING_STATUS[listing.status]} />
              {listing.status === "pending-review" ? (
                <Waiting since={listing.submittedAt ?? listing.updatedAt} />
              ) : (
                <span className="text-caption text-muted-foreground">Updated {formatRelative(listing.updatedAt)}</span>
              )}
            </div>
          </div>
          {/* Only these two statuses have a public page; the others would open "not available". */}
          {(listing.status === "active" || listing.status === "pending-review") && !landlordHidden && (
            <Button variant="outline" size="sm" asChild>
              <Link to={PATHS.listing(listing.id)} target="_blank">
                <ExternalLink aria-hidden="true" />
                Open listing
              </Link>
            </Button>
          )}
        </header>

        <section aria-label="Submitted details" className="border-t border-border pt-4">
          <FactList>
            <dt>Address</dt>
            <dd>{fullAddress(listing)}</dd>
            <dt>Rent</dt>
            <dd className="tabular">
              {formatPeso(listing.priceFrom)}
              {listing.priceTo > listing.priceFrom && ` to ${formatPeso(listing.priceTo)}`} {priceUnitLong(listing.pricingBasis)}
            </dd>
            <dt>Advance</dt>
            <dd>{formatMonths(listing.terms.advanceMonths)}</dd>
            <dt>Deposit</dt>
            <dd>{formatMonths(listing.terms.depositMonths)}</dd>
            <dt>Units</dt>
            <dd>{listing.units.length ? `${pluralize(listing.units.length, "unit")}: ${listing.units.map((u) => u.name).join(", ")}. ${slotsLine(listing)}` : "None"}</dd>
          </FactList>
        </section>

        <section aria-label="Photos and description" className="space-y-4 border-t border-border pt-5">
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none sm:-mx-5 sm:px-5">
            {listing.photos.map((p) => (
              <li key={p.id} className="relative shrink-0">
                <Photo src={p.src} alt={p.alt} className="aspect-[4/3] w-52 rounded-lg" />
                <SamplePhotoLabel photo={p} className="absolute bottom-2 left-2" />
              </li>
            ))}
          </ul>
          <p className="max-w-prose text-sm leading-relaxed">{listing.description}</p>
          {listing.photos.length > 0 && <PhotoUses uses={photoUses} sample={listing.photos.some((p) => p.sample)} />}
        </section>

        <section className="space-y-3 border-t border-border pt-5">
          <h3 className="font-sans text-sm font-semibold">Landlord verification</h3>
          <VerificationChecks verifications={listing.landlord.verifications} />
          <LandlordCase landlordId={listing.landlord.id} name={listing.landlord.displayName}>
            <Button variant="outline" size="sm" className="pointer-coarse:h-11">
              Open case<span className="sr-only"> for {listing.landlord.displayName}</span>
            </Button>
          </LandlordCase>
        </section>

        <section className="space-y-3 border-t border-border pt-5">
          <h3 className="font-sans text-sm font-semibold">Reports ({reports.length})</h3>
          {reports.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reports on this listing.</p>
          ) : (
            <ul className="divide-y divide-border">
              {reports.map((r) => (
                <li key={r.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                  <div className="mb-0.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{REPORT_REASONS[r.reason].label}</span>
                    <MetaBadge meta={REPORT_STATUS[r.status]} />
                  </div>
                  <p className="text-muted-foreground">{r.details}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {landlordHidden && (
          <p className="border-t border-border pt-5 text-sm text-muted-foreground">
            Hidden from renters because the landlord's account is suspended. It comes back when the account is reactivated.
          </p>
        )}

        {listing.moderationNote && (
          <section className="space-y-1 border-t border-border pt-5">
            <h3 className="font-sans text-sm font-semibold">Last note to landlord</h3>
            <p className="text-sm text-muted-foreground">{listing.moderationNote}</p>
          </section>
        )}

        <DecisionHistory targetIds={[listing.id]} />

        {NO_ACTIONS_HELP[listing.status] && <p className="border-t border-border pt-5 text-sm text-muted-foreground">{NO_ACTIONS_HELP[listing.status]}</p>}
      </div>

      {actions.length > 0 && (
        <DecisionBar>
          {asking ? (
            <NoteStep
              label="Note to landlord"
              hint={`Add a note of at least ${DECISION_NOTE_MIN} characters so the landlord knows what to fix.`}
              placeholder="e.g. “Photos don't match the address. Please upload photos of the actual rooms.”"
              confirmLabel={CONFIRM_LABEL[asking] ?? ACTION_LABEL[asking]}
              variant={asking === "request-changes" ? "default" : "destructive"}
              pending={moderate.isPending}
              onConfirm={(note) => moderate.mutate({ action: asking, note })}
              onCancel={cancel}
            />
          ) : (
          <div ref={actionsRef} className="flex flex-wrap justify-end gap-2">
            {actions.map((action) =>
              action === "archive" ? (
                <AlertDialog key={action}>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" className="pointer-coarse:h-11" disabled={moderate.isPending}>
                      Archive
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Archive {listing.name}?</AlertDialogTitle>
                      <AlertDialogDescription>It will be hidden from search. The landlord can restore it as a draft and resubmit.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep listing</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={() => run("archive")}>
                        Archive listing
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : (
                <Button
                  key={action}
                  data-decision={action}
                  className="pointer-coarse:h-11"
                  variant={action === "approve" ? "default" : action === "request-changes" ? "outline" : "destructive"}
                  disabled={moderate.isPending}
                  onClick={() => run(action)}
                >
                  {moderate.isPending && moderate.variables.action === action && <Loader2 className="animate-spin" aria-hidden="true" />}
                  {ACTION_LABEL[action]}
                </Button>
              ),
            )}
          </div>
          )}
        </DecisionBar>
      )}
    </>
  )
}
