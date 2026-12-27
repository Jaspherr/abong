import { toast } from "sonner"
import { LineHouse } from "@/components/common/line-house"
import { slotCounts } from "@/lib/availability"
import { pluralize } from "@/lib/format"
import type { ManagedProperty } from "@/services"

/** Says the availability is confirmed. The house lights up only if there is a slot to offer. */
export function toastAvailabilityConfirmed(properties: ManagedProperty[]) {
  const { open } = slotCounts(properties.flatMap((p) => p.units))
  toast.success(properties.length === 1 ? `Availability confirmed for ${properties[0].name}` : `Availability confirmed for ${properties.length} properties`, {
    description: open ? `${pluralize(open, "slot")} open` : "No slots open right now",
    icon: <LineHouse lit={open > 0} arrives className="w-8 text-primary" />,
    classNames: { icon: "mr-1.5! size-8!" },
  })
}
