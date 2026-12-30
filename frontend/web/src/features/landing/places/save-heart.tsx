import { useFavoriteIds, useToggleFavorite } from "@/features/favorites/use-favorites"
import { flyKey } from "./fly-key"

const HEART = "M12 20.4C5.6 15.9 3 12.7 3 9.1 3 6.3 5.2 4.3 7.7 4.3c1.7 0 3.3.9 4.3 2.4 1-1.5 2.6-2.4 4.3-2.4 2.5 0 4.7 2 4.7 4.8 0 3.6-2.6 6.8-9 11.3Z"

/** Saves a place. The heart fills from the bottom, then a small key flies to the ring in the header. */
export function SaveHeart({ listingId, name, className }: { listingId: string; name: string; className?: string }) {
  const saved = useFavoriteIds().has(listingId)
  const toggle = useToggleFavorite()
  return (
    <button
      type="button"
      className={className ? `l-heart ${className}` : "l-heart"}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from saved` : `Save ${name}`}
      onClick={(event) => {
        if (!saved) flyKey(event.currentTarget)
        toggle.mutate({ listingId, name })
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path className="l-heart-fill" d={HEART} />
        <path d={HEART} />
      </svg>
    </button>
  )
}
