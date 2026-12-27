import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CalendarClock, Check, CheckCheck, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { viewingStage } from "@/lib/viewing-stage"
import { ServiceError, viewingsService, type ViewingWithContext } from "@/services"
import type { ViewingStatus } from "@/types"
import { RescheduleDialog } from "./reschedule-dialog"
import { ViewingOutcome } from "./viewing-outcome"

function useViewingMutation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: ViewingStatus; note?: string }) => viewingsService.setStatus(id, status, note),
    onSuccess: () => client.invalidateQueries({ queryKey: ["viewings"] }),
    onError: (error) => toast.error(error instanceof ServiceError ? error.message : "That didn't save. Try again."),
  })
}

function DeclineDialog({ viewing }: { viewing: ViewingWithContext }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState("")
  const mutation = useViewingMutation()
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="pointer-coarse:h-11">
          <X aria-hidden="true" />
          Decline
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Decline {viewing.renter.name}'s request?</DialogTitle>
          <DialogDescription>A short reason helps the renter pick another time or place.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor={`decline-${viewing.id}`}>Message to renter</Label>
          <Textarea id={`decline-${viewing.id}`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sorry, the room was just reserved." />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Keep request
          </Button>
          <Button
            variant="destructive"
            disabled={mutation.isPending}
            onClick={() =>
              mutation.mutate(
                { id: viewing.id, status: "declined", note: note.trim() || undefined },
                {
                  onSuccess: () => {
                    setOpen(false)
                    toast("Request declined", { description: `${viewing.renter.name} has been notified.` })
                  },
                },
              )
            }
          >
            Decline request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const reschedule = (viewing: ViewingWithContext, label: string) => (
  <RescheduleDialog viewing={viewing} side="landlord">
    <Button variant="outline" size="sm" className="pointer-coarse:h-11">
      <CalendarClock aria-hidden="true" />
      {label}
    </Button>
  </RescheduleDialog>
)

export function LandlordViewingActions({ viewing, showQuestion }: { viewing: ViewingWithContext; showQuestion?: boolean }) {
  const mutation = useViewingMutation()
  const stage = viewingStage(viewing, "landlord")
  if (stage === "needs-reply") {
    return (
      <>
        <Button
          size="sm"
          className="pointer-coarse:h-11"
          disabled={mutation.isPending}
          onClick={() =>
            mutation.mutate({ id: viewing.id, status: "confirmed" }, { onSuccess: () => toast.success(`Viewing confirmed with ${viewing.renter.name}`) })
          }
        >
          <Check aria-hidden="true" />
          Confirm
        </Button>
        {reschedule(viewing, "Reschedule")}
        <DeclineDialog viewing={viewing} />
      </>
    )
  }
  if (stage === "expired") return reschedule(viewing, "Suggest a new time")
  if (stage === "awaiting-outcome") return <ViewingOutcome viewing={viewing} side="landlord" showQuestion={showQuestion} />
  if (stage === "upcoming") {
    return (
      <>
        <Button
          size="sm"
          className="pointer-coarse:h-11"
          variant="outline"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate({ id: viewing.id, status: "completed" }, { onSuccess: () => toast.success("Marked as completed") })}
        >
          <CheckCheck aria-hidden="true" />
          Mark completed
        </Button>
        {reschedule(viewing, "Reschedule")}
      </>
    )
  }
  return null
}
