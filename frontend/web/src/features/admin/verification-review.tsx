import { useMutation, useQueryClient } from "@tanstack/react-query"
import { FileText, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { MetaBadge } from "@/components/common/status-badge"
import { Button } from "@/components/ui/button"
import { DECISION_NOTE_MIN, VERIFICATION_STATUS, VERIFICATION_TYPES } from "@/constants/status"
import { formatDate } from "@/lib/format"
import { verificationService, type VerificationQueueItem } from "@/services"
import { decisionError } from "./decision-error"
import { DecisionHistory } from "./decision-history"
import { NoteStep } from "./note-step"
import { DecisionBar, FactList } from "./review-split"
import { useNoteStep } from "./use-note-step"
import { Waiting } from "./waiting"

type Decision = "verified" | "needs-update" | "rejected"

/**
 * `earlier` holds the landlord's other submissions of the same check, so a resubmission
 * can be judged against what was asked for last time.
 */
export function VerificationReview({
  item,
  earlier,
  onDecided,
}: {
  item: VerificationQueueItem
  earlier: VerificationQueueItem[]
  onDecided: () => void
}) {
  const client = useQueryClient()
  const { asking, ask, close, cancel, actions: actionsRef } = useNoteStep<Decision>()
  const review = useMutation({
    mutationFn: ({ decision, note }: { decision: Decision; note?: string }) => verificationService.review(item.id, decision, note),
    onSuccess: async (_r, { decision }) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["admin"] }),
        client.invalidateQueries({ queryKey: ["verification"] }),
        client.invalidateQueries({ queryKey: ["listings"] }),
      ])
      toast.success(decision === "verified" ? "Marked as verified" : decision === "needs-update" ? "Asked landlord for an update" : "Verification rejected")
      close()
      onDecided()
    },
    onError: (error) => toast.error(decisionError(error)),
  })

  return (
    <>
      <div className="space-y-6 p-4 sm:p-5">
        <header className="space-y-1">
          <h2 className="type-subsection">
            {VERIFICATION_TYPES[item.type].label} check: {item.landlordName}
          </h2>
          <p className="text-meta text-muted-foreground">Submitted {formatDate(item.submittedAt, "MMM d, yyyy 'at' h:mm a")}</p>
          {item.status === "pending" && <Waiting since={item.submittedAt} />}
        </header>

        <FactList>
          <dt>Landlord</dt>
          <dd>{item.landlordName}</dd>
          <dt>Email</dt>
          <dd className="truncate">{item.landlordEmail}</dd>
          {item.propertyName && (
            <>
              <dt>Property</dt>
              <dd>{item.propertyName}</dd>
            </>
          )}
          <dt>Status</dt>
          <dd>
            <MetaBadge meta={VERIFICATION_STATUS[item.status]} />
          </dd>
        </FactList>

        <section className="space-y-3 border-t border-border pt-5">
          <h3 className="font-sans text-sm font-semibold">Documents</h3>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {item.documents.map((d) => (
              <li key={d.label} className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/50 p-3 text-center">
                <FileText className="size-6 text-muted-foreground" aria-hidden="true" />
                <span className="text-sm font-medium">{d.label}</span>
                <span className="text-caption text-muted-foreground">Preview unavailable in demo build</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2 border-t border-border pt-5 text-sm">
          <h3 className="font-sans font-semibold">Checklist</h3>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {item.type === "identity" && (
              <>
                <li>Name on ID matches the account name</li>
                <li>Selfie matches the ID photo</li>
                <li>ID is not expired</li>
              </>
            )}
            {item.type === "property" && (
              <>
                <li>Name on document matches the landlord or a stated manager</li>
                <li>Address matches the listing's barangay and town</li>
                <li>Document is recent (within 12 months for bills)</li>
              </>
            )}
            {item.type === "contact" && <li>OTP confirmed on the registered mobile number</li>}
          </ul>
        </section>

        {item.reviewerNote && <p className="rounded-lg bg-info-soft p-3 text-sm text-info">Previous note: {item.reviewerNote}</p>}

        {earlier.length > 0 && (
          <section className="space-y-3 border-t border-border pt-5">
            <h3 className="font-sans text-sm font-semibold">Earlier submissions of this check</h3>
            <ul className="space-y-3">
              {earlier.map((previous) => (
                <li key={previous.id} className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <MetaBadge meta={VERIFICATION_STATUS[previous.status]} />
                    <span className="text-meta text-muted-foreground">Submitted {formatDate(previous.submittedAt)}</span>
                  </div>
                  {previous.reviewerNote && <p className="mt-1 text-muted-foreground">{previous.reviewerNote}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        <DecisionHistory targetIds={[item.id]} />
      </div>

      {item.status === "pending" && (
        <DecisionBar>
          {asking ? (
            <NoteStep
              label="Note to landlord"
              hint={`Explain what's wrong in at least ${DECISION_NOTE_MIN} characters, so the landlord can fix it.`}
              confirmLabel={asking === "rejected" ? "Reject check" : "Request update"}
              variant={asking === "rejected" ? "destructive" : "default"}
              pending={review.isPending}
              onConfirm={(note) => review.mutate({ decision: asking, note })}
              onCancel={cancel}
            />
          ) : (
            <div ref={actionsRef} className="flex flex-wrap justify-end gap-2">
              <Button variant="destructive" className="pointer-coarse:h-11" data-decision="rejected" disabled={review.isPending} onClick={() => ask("rejected")}>
                Reject
              </Button>
              <Button variant="outline" className="pointer-coarse:h-11" data-decision="needs-update" disabled={review.isPending} onClick={() => ask("needs-update")}>
                Request update
              </Button>
              <Button className="pointer-coarse:h-11" disabled={review.isPending} onClick={() => review.mutate({ decision: "verified" })}>
                {review.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                Approve
              </Button>
            </div>
          )}
        </DecisionBar>
      )}
    </>
  )
}
