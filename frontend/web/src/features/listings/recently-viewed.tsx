import { useMemo } from "react"
import { Button } from "@/components/ui/button"
import { recentlyViewedService } from "@/services"
import { ListingMiniCard } from "./listing-mini-card"
import { useListings } from "./queries"
import { useRecentlyViewed } from "./use-device-lists"

/** Places opened on this device, for finding one again that wasn't saved. Shows nothing until there is one. */
export function RecentlyViewed({ saved, className }: { saved: string[]; className?: string }) {
  const viewed = useRecentlyViewed()
  const ids = useMemo(() => viewed.filter((id) => !saved.includes(id)), [viewed, saved])
  const { data } = useListings(ids)
  // The service returns them in its own order, and leaves out places that aren't listed any more.
  const listings = ids.flatMap((id) => data?.find((listing) => listing.id === id) ?? [])
  if (listings.length === 0) return null

  return (
    <section aria-labelledby="recent-title" className={className}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="recent-title" className="type-subsection">
            Recently viewed
          </h2>
          <p className="mt-1 text-meta text-muted-foreground">Only on this device.</p>
        </div>
        <Button variant="ghost" size="sm" className="pointer-coarse:h-11" onClick={() => recentlyViewedService.clear()}>
          Clear
        </Button>
      </div>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {listings.map((listing) => (
          <li key={listing.id} className="min-w-0">
            <ListingMiniCard listing={listing} />
          </li>
        ))}
      </ul>
    </section>
  )
}
