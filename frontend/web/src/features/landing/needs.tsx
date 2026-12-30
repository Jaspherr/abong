import { useCallback, useDeferredValue, useMemo, useState, useSyncExternalStore, type ReactNode } from "react"
import { PROPERTY_TYPE_ORDER } from "@/constants/listing"
import { useMyPlace } from "@/features/discovery/use-my-place"
import { useSearchListings, useUniversities } from "@/features/listings/queries"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { rankFits, type Fit, type FitSort } from "@/lib/fit"
import { keyCuts } from "@/lib/key-cuts"
import type { Needs } from "@/lib/needs"
import { renterNeedsService } from "@/services"
import type { Listing, PropertyType } from "@/types"
import { AnswersContext, NumbersContext, ResultsContext, type Answers, type Numbers, type Results } from "./needs-context"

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

  const schoolIndex = place ? schools.findIndex((school) => school.slug === place.slug) : null
  const kindIndex = kind ? PROPERTY_TYPE_ORDER.indexOf(kind) : null
  const cuts = useMemo(() => keyCuts({ ...needs, schoolIndex, kindIndex }), [needs, schoolIndex, kindIndex])
  const numbers = useMemo<Numbers>(() => ({ needs, changeNeeds, cuts }), [needs, changeNeeds, cuts])
  const answers = useMemo<Answers>(() => ({ place, setPlace, kind, setKind, sort, setSort, schools }), [place, setPlace, kind, sort, schools])

  // Showing the places again is a lot of work for a phone. Deferred, it's done after the control
  // has answered, a piece at a time, and the next press doesn't have to wait for the rest of it.
  const settled = useDeferredValue(useDebouncedValue(needs, SETTLE_MS))
  const shownKind = useDeferredValue(kind)
  const shownSort = useDeferredValue(sort)
  const ranked = useMemo(() => {
    const { fitting, rest } = rankFits(listings, settled, { sort: shownSort })
    const everyKind = [...fitting, ...rest]
    return { everyKind, fitCounts: countFits(everyKind) }
  }, [listings, settled, shownSort])

  const shown = useMemo(() => {
    const ofKind = shownKind ? ranked.everyKind.filter(({ listing }) => listing.type === shownKind) : ranked.everyKind
    const fitting = ofKind.filter((fit) => fit.fits)
    const rest = ofKind.filter((fit) => !fit.fits)
    const closest = (fits: Fit[]) => fits.find(({ listing }) => listing.slots.open > 0)
    return { fitting, rest, best: fitting[0] ?? closest(rest) ?? closest(ranked.everyKind) ?? null }
  }, [ranked, shownKind])

  const status = isPending ? "loading" : isLoadingError ? "error" : "ready"
  const updating = isFetching && status === "ready"
  const results = useMemo<Results>(
    () => ({ status, updating, retry: () => void refetch(), needs: settled, kind: shownKind, sort: shownSort, ...ranked, ...shown }),
    [status, updating, refetch, settled, shownKind, shownSort, ranked, shown],
  )

  return (
    <NumbersContext value={numbers}>
      <AnswersContext value={answers}>
        <ResultsContext value={results}>{children}</ResultsContext>
      </AnswersContext>
    </NumbersContext>
  )
}
