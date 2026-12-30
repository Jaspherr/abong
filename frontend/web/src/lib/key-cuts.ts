/** A renter's five answers. A school or kind is its place in the list, or null when none is chosen. */
export interface KeyAnswers {
  rent: number
  cash: number
  people: number
  schoolIndex: number | null
  kindIndex: number | null
}

/** How deep each answer cuts, as a share of the blade: rent, cash, people, school, kind. */
export type KeyCuts = readonly [rent: number, cash: number, people: number, school: number, kind: number]

/** Money cuts shallower as it grows, quickly at first, so small changes in a small budget still show. */
const moneyCut = (amount: number, range: number) => 0.17 - 0.135 * Math.sqrt(Math.min(1, Math.max(0, (amount - 1500) / range)))

/** The same answers always cut the same key. */
export function keyCuts({ rent, cash, people, schoolIndex, kindIndex }: KeyAnswers): KeyCuts {
  return [
    moneyCut(rent, 9000),
    moneyCut(cash, 26_000),
    0.05 + 0.017 * (people - 1),
    // A saved workplace has no place in the list of schools (-1).
    schoolIndex === null || schoolIndex < 0 ? 0.1 : 0.045 + 0.0125 * schoolIndex,
    kindIndex === null ? 0.08 : 0.04 + 0.0165 * (kindIndex + 1),
  ]
}

const EDGE_TOP = 2
const EDGE_HEIGHT = 95
const CUT_CENTRES = [40, 74, 108, 142, 176] as const
/** Half the flat floor of a cut, and how far its sides lean for each pixel down. */
const FLOOR = 4
const LEAN = 0.62

/** The edge of that key drawn as a line `width` pixels long: five cuts near the start, then straight on. */
export function keyEdgePath(cuts: KeyCuts, width: number) {
  const notches = cuts.map((cut, index) => {
    const depth = cut * EDGE_HEIGHT
    const x = CUT_CENTRES[index]
    const floor = (EDGE_TOP + depth).toFixed(1)
    const lean = depth * LEAN
    return `L${(x - FLOOR - lean).toFixed(1)} ${EDGE_TOP}L${x - FLOOR} ${floor}H${x + FLOOR}L${(x + FLOOR + lean).toFixed(1)} ${EDGE_TOP}`
  })
  return `M0 ${EDGE_TOP}H${CUT_CENTRES[0] - 22}${notches.join("")}H${width}`
}
