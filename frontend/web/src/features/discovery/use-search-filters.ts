import { useCallback, useMemo } from "react"
import { useSearchParams } from "react-router"
import type { SearchFilters } from "@/types"
import { parseFilters, serializeFilters } from "./search-params"

/** Changing a filter updates the address, not the page: no new history entry and no jump to the top. */
const IN_PLACE = { replace: true, preventScrollReset: true }

export function useSearchFilters() {
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => parseFilters(params), [params])

  const update = useCallback(
    (patch: Partial<SearchFilters>) => {
      setParams((current) => serializeFilters({ ...parseFilters(current), ...patch }), IN_PLACE)
    },
    [setParams],
  )

  const replaceAll = useCallback(
    (next: SearchFilters) => setParams(serializeFilters(next), IN_PLACE),
    [setParams],
  )

  return { filters, update, replaceAll }
}
