export type SectionState = "unfinished" | "check-defaults" | "done"

/** A section filled in only by default answers isn't finished until the landlord has looked at it. */
export function sectionState({ missing, onlyDefaults, seen }: { missing: boolean; onlyDefaults: boolean; seen: boolean }): SectionState {
  if (missing) return "unfinished"
  return onlyDefaults && !seen ? "check-defaults" : "done"
}
