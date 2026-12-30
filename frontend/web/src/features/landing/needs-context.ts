import { createContext, useContext } from "react"
import type { Fit, FitSort, Needs } from "@/lib/fit"
import type { KeyCuts } from "@/lib/key-cuts"
import type { UniversityWithRent } from "@/services"
import type { PlaceSuggestion, PropertyType } from "@/types"

/** What the renter has answered. Changes on every step of a slider. */
export interface Answers {
  needs: Needs
  changeNeeds: (change: Partial<Needs>) => void
  /** Their school, or a workplace or landmark they saved on another page. */
  place: PlaceSuggestion | null
  setPlace: (place: PlaceSuggestion | null) => void
  kind: PropertyType | null
  setKind: (kind: PropertyType | null) => void
  sort: FitSort
  setSort: (sort: FitSort) => void
  schools: UniversityWithRent[]
  cuts: KeyCuts
}

/** Every place judged by those answers. Follows a moment after them, so dragging a slider stays light. */
export interface Results {
  status: "loading" | "error" | "ready"
  /** A new school is being measured. The places shown are still the last ones. */
  updating: boolean
  retry: () => void
  /** The answers these places were judged by. */
  needs: Needs
  kind: PropertyType | null
  sort: FitSort
  fitting: Fit[]
  rest: Fit[]
  /** Places of every kind, best first. */
  everyKind: Fit[]
  /** How many fit of each kind. */
  fitCounts: Record<PropertyType | "all", number>
  /** The first that fits, or else the closest one that's open. Null when nothing is open. */
  best: Fit | null
}

export const AnswersContext = createContext<Answers | null>(null)
export const ResultsContext = createContext<Results | null>(null)

export function useAnswers() {
  const value = useContext(AnswersContext)
  if (!value) throw new Error("useAnswers must be used inside NeedsProvider")
  return value
}

export function useResults() {
  const value = useContext(ResultsContext)
  if (!value) throw new Error("useResults must be used inside NeedsProvider")
  return value
}
