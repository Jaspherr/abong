import { PROPERTY_TYPES } from "@/constants/listing"
import { formatPeso } from "@/lib/format"
import type { SearchFilters } from "@/types"
import { placeFromFilters } from "./place-filters"

/** Human-readable summary used as the default name for a saved search. */
export function describeFilters(f: SearchFilters) {
  const place = placeFromFilters(f)
  const where = f.near ? `Near ${place?.label ?? f.near}` : (place?.label ?? f.location ?? "All of Pangasinan")
  const parts = [where]
  if (f.types?.length) parts.push(f.types.map((t) => PROPERTY_TYPES[t].plural.toLowerCase()).join(" or "))
  if (f.priceMax) parts.push(`up to ${formatPeso(f.priceMax)}`)
  return parts.join(", ")
}
