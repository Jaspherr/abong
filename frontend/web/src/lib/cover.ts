import type { Property } from "@/types"

/**
 * The photo that stands for a listing. A stock photo of a room would pass for the real one, so
 * those listings are drawn instead. A stock building may stand in, as long as it's labelled.
 */
export function coverPhoto({ photos: [first] }: Pick<Property, "photos">) {
  return first?.sample === "room" ? undefined : first
}
