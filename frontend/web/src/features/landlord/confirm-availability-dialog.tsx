import { Loader2 } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link } from "react-router"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { PATHS } from "@/constants/app"
import { UNIT_STATUSES } from "@/constants/listing"
import { slotsLine } from "@/features/listings/listing-utils"
import { slotCounts } from "@/lib/availability"
import { formatDate, formatRelative } from "@/lib/format"
import { propertiesService, type ManagedProperty } from "@/services"
import type { RentalUnit } from "@/types"
import { usePropertyAction } from "./queries"

function roomLine(unit: RentalUnit) {
  const { open, soon, total } = slotCounts([unit])
  if (open) return unit.pricing === "per-bed" ? `${open} of ${total} beds open` : "Open"
  if (soon) return `Opens ${formatDate(unit.availableFrom, "MMM d")}`
  return unit.status === "available" ? "Full" : UNIT_STATUSES[unit.status]
}

/** Shows what renters see for every live property, so one confirmation covers them all and nothing is confirmed unseen. */
export function ConfirmAvailabilityDialog({ properties, children }: { properties: ManagedProperty[]; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const confirm = usePropertyAction((landlordId, ids: string[]) => propertiesService.confirmAvailabilityOf(landlordId, ids))
  const count = properties.length

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Are these still right?</DialogTitle>
          <DialogDescription>Check the open slots for each property. Renters see the date you last confirmed.</DialogDescription>
        </DialogHeader>
        <ul className="-mx-4 min-h-0 flex-1 divide-y divide-border overflow-y-auto border-y border-border px-4">
          {properties.map((p) => (
            <li key={p.id} className="py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold break-words">{p.name}</p>
                  <p className="text-meta">
                    <span className="font-medium">{slotsLine(p)}</span>
                    <span className="text-muted-foreground">. Confirmed {formatRelative(p.availabilityConfirmedAt)}</span>
                  </p>
                </div>
                <Button variant="outline" size="sm" className="pointer-coarse:h-11" asChild>
                  <Link to={PATHS.landlord.property(p.id)}>
                    Update
                    <span className="sr-only"> rooms at {p.name}</span>
                  </Link>
                </Button>
              </div>
              <dl className="mt-2 space-y-1 text-meta">
                {p.units.map((unit) => (
                  <div key={unit.id} className="flex items-baseline justify-between gap-4">
                    <dt className="min-w-0 text-muted-foreground">{unit.name}</dt>
                    <dd className="shrink-0 tabular">{roomLine(unit)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" className="pointer-coarse:h-11">
              Not yet
            </Button>
          </DialogClose>
          <Button
            className="pointer-coarse:h-11"
            disabled={confirm.isPending}
            onClick={() =>
              confirm.mutate(
                properties.map((p) => p.id),
                {
                  onSuccess: () => {
                    setOpen(false)
                    toast.success(count === 1 ? `Availability confirmed for ${properties[0].name}` : `Availability confirmed for ${count} properties`)
                  },
                },
              )
            }
          >
            {confirm.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {count === 1 ? "Confirm" : `Confirm all ${count}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
