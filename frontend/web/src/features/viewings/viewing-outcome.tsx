import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ServiceError, viewingsService, type ViewingWithContext } from "@/services"
import type { ViewingSide } from "@/types"
import { RescheduleDialog } from "./reschedule-dialog"

/** Asked once a confirmed viewing's time has passed. Each side answers for itself. */
export function ViewingOutcome({ viewing, side, showQuestion = true }: { viewing: ViewingWithContext; side: ViewingSide; showQuestion?: boolean }) {
  const client = useQueryClient()
  const answer = useMutation({
    mutationFn: (outcome: "happened" | "missed") => viewingsService.recordOutcome(viewing.id, side, outcome),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["viewings"] })
      client.invalidateQueries({ queryKey: ["reviews"] })
      toast.success("Thanks, that's recorded")
    },
    onError: (error) => toast.error(error instanceof ServiceError ? error.message : "That didn't save. Try again."),
  })
  return (
    <div role="group" aria-label="Did this viewing happen?" className="space-y-2">
      {showQuestion && <p className="text-meta font-semibold">Did this viewing happen?</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="pointer-coarse:h-11" disabled={answer.isPending} onClick={() => answer.mutate("happened")}>
          Yes
        </Button>
        <Button size="sm" className="pointer-coarse:h-11" variant="outline" disabled={answer.isPending} onClick={() => answer.mutate("missed")}>
          No
        </Button>
        <RescheduleDialog viewing={viewing} side={side}>
          <Button size="sm" className="pointer-coarse:h-11" variant="outline">
            Rescheduled
          </Button>
        </RescheduleDialog>
      </div>
    </div>
  )
}
