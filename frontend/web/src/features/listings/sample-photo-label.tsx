import { cn } from "@/lib/utils"
import type { ListingPhoto } from "@/types"

/** Says that a demo photo isn't of the place itself. Nothing is shown for photos a landlord added. */
export function SamplePhotoLabel({ photo, className }: { photo?: ListingPhoto; className?: string }) {
  if (!photo?.sample) return null
  return <span className={cn("pointer-events-none shrink-0 rounded-sm bg-ink/80 px-1.5 py-0.5 text-caption font-medium text-white", className)}>Sample photo</span>
}
