import { useCallback, useMemo, useState, useSyncExternalStore, type ReactNode } from "react"
import { PROPERTY_TYPE_ORDER } from "@/constants/listing"
import { useMyPlace } from "@/features/discovery/use-my-place"
import { useSearchListings, useUniversities } from "@/features/listings/queries"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { rankFits, type Fit, type FitSort, type Needs } from "@/lib/fit"
import { keyCuts } from "@/lib/key-cuts"
import { renterNeedsService } from "@/services"
import type { Listing, PropertyType } from "@/types"
import { AnswersContext, ResultsContext, type Answers, type Results } from "./needs-context"

/** Results follow this long after the last change to a slider. */
const SETTLE_MS = 110

const NO_LISTINGS: Listing[] = []

function countFits(fits: Fit[]) {
  const counts = { all: 0, ...Object.fromEntries(PROPERTY_TYPE_ORDER.map((type) => [type, 0])) } as Results["fitCounts"]
  for (const { fits: isFit, listing } of fits) {
    if (!isFit) continue
    counts.all += 1
    counts[listing.type] += 1
  }
  return counts
}

/** The renter's answers and the places judged by them, for every section of the landing page. */
export function NeedsProvider({ children }: { children: ReactNode }) {
  const needs = useSyncExternalStore(renterNeedsService.subscribe, renterNeedsService.get)
  const { place, setPlace } = useMyPlace()
  const [kind, setKind] = useState<PropertyType | null>(null)
  const [sort, setSort] = useState<FitSort>("fit")

  const { data: schools = [] } = useUniversities()
  // Everything a renter can see. Rent, cash, people and kind are worked out here, so they answer at once.
  const { data, isPending, isLoadingError, isFetching, refetch } = useSearchListings({})
  const listings = data?.listings ?? NO_LISTINGS

  const changeNeeds = useCallback((change: Partial<Needs>) => renterNeedsService.set({ ...renterNeedsService.get(), ...change }), [])

  const cuts = keyCuts({
    ...needs,
    schoolIndex: place ? schools.findIndex((school) => school.slug === place.slug) : null,
    kindIndex: kind ? PROPERTY_TYPE_ORDER.indexOf(kind) : null,
  })
  const answers: Answers = { needs, changeNeeds, place, setPlace, kind, setKind, sort, setSort, schools, cuts }

  const settled = useDebouncedValue(needs, SETTLE_MS)
  const ranked = useMemo(() => {
    const { fitting, rest } = rankFits(listings, settled, { sort })
    const everyKind = [...fitting, ...rest]
    return { everyKind, fitCounts: countFits(everyKind) }
  }, [listings, settled, sort])

  const shown = useMemo(() => {
    const ofKind = kind ? ranked.everyKind.filter(({ listing }) => listing.type === kind) : ranked.everyKind
    const fitting = ofKind.filter((fit) => fit.fits)
    const rest = ofKind.filter((fit) => !fit.fits)
    const closest = (fits: Fit[]) => fits.find(({ listing }) => listing.slots.open > 0)
    return { fitting, rest, best: fitting[0] ?? closest(rest) ?? closest(ranked.everyKind) ?? null }
  }, [ranked, kind])

  const status = isPending ? "loading" : isLoadingError ? "error" : "ready"
  const updating = isFetching && status === "ready"
  const results = useMemo<Results>(
    () => ({ status, updating, retry: () => void refetch(), needs: settled, kind, sort, ...ranked, ...shown }),
    [status, updating, refetch, settled, kind, sort, ranked, shown],
  )

  return (
    <AnswersContext value={answers}>
      <ResultsContext value={results}>{children}</ResultsContext>
    </AnswersContext>
  )
}
