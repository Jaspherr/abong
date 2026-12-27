import type { CSSProperties } from "react"
import { useViewTransitionState } from "react-router"
import { PATHS } from "@/constants/app"

/**
 * Names a listing's cover while its page opens or closes, so the browser carries it from the card
 * to the page. Put the style on the cover and `viewTransition` on the link.
 */
export function useCoverTransition(listingId: string): CSSProperties | undefined {
  const travelling = useViewTransitionState(PATHS.listing(listingId))
  return travelling ? ({ viewTransitionName: `cover-${listingId}`, viewTransitionClass: "cover" } as CSSProperties) : undefined
}
