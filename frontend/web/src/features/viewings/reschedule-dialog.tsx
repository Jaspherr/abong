import { useMutation, useQueryClient } from "@tanstack/react-query"
import { addDays, format, parseISO, startOfToday } from "date-fns"
import { Loader2 } from "lucide-react"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatTime } from "@/lib/format"
import { hasViewingPassed } from "@/lib/viewing-stage"
import { ServiceError, viewingsService, type ViewingWithContext } from "@/services"
import type { ViewingSide } from "@/types"
import { TimeSlotPicker } from "./time-slot-picker"

/** Moves a viewing to another time. A landlord's new time stands; a renter's goes back to the landlord to confirm. */
export function RescheduleDialog({ viewing, side, children }: { viewing: ViewingWithContext; side: ViewingSide; children: ReactNode }) {
  const client = useQueryClient()
  // A time that has passed is no starting point: leave it empty so it can't be sent again.
  const passed = hasViewingPassed(viewing)
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState<Date | undefined>(passed ? undefined : parseISO(viewing.date))
  const [time, setTime] = useState<string | undefined>(passed ? undefined : viewing.time)
  const [note, setNote] = useState("")
  const mutation = useMutation({
    mutationFn: () => viewingsService.reschedule(viewing.id, { date: format(date!, "yyyy-MM-dd"), time: time!, by: side, note: note.trim() || undefined }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["viewings"] })
      client.invalidateQueries({ queryKey: ["listings"] })
      setOpen(false)
      toast.success(side === "landlord" ? "New time sent" : "New time requested", { description: `${format(date!, "EEE, MMM d")} at ${formatTime(time!)}` })
    },
    onError: (error) => toast.error(error instanceof ServiceError ? error.message : "That didn't save. Try again."),
  })
  const today = startOfToday()
  const when = `${format(parseISO(viewing.date), "EEE, MMM d")} at ${formatTime(viewing.time)}`
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{side === "landlord" ? "Suggest a new time" : "Ask for a new time"}</DialogTitle>
          <DialogDescription>
            {side === "landlord" ? `${viewing.renter.name} asked for ${when}.` : `Your viewing was for ${when}. ${viewing.landlordName} will confirm the new time.`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
          <Calendar
            mode="single"
            selected={date}
            onSelect={setDate}
            disabled={[{ before: addDays(today, 1) }, { after: addDays(today, 45) }]}
            className="rounded-xl border border-border bg-card [--cell-size:--spacing(9)]"
          />
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Time</legend>
            <TimeSlotPicker value={time} onChange={setTime} name={`reschedule-${viewing.id}`} />
          </fieldset>
        </div>
        {side === "landlord" && (
          <div className="space-y-1.5">
            <Label htmlFor={`resched-note-${viewing.id}`}>Note</Label>
            <Textarea id={`resched-note-${viewing.id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Mornings are better for us that week." />
          </div>
        )}
        <DialogFooter>
          <Button disabled={!date || !time || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            Send new time
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
