import { formatPeso } from "@/lib/format"

/** How much of the list a room gets: a large card, a smaller one, or one short line. */
export type Shown = "large" | "medium" | "line"

export interface HowItShows {
  shown: Shown
  /** What the card says about the rent. */
  note: string
  fits: boolean
  /** Why it isn't large, in the landlord's terms. Empty when it is. */
  why: string
}

/** Past this share over a renter's rent, a room drops to a line. */
const FAR_OVER = 0.25

/** How a landlord's room looks to a renter who can pay `theirs` a month. */
export function howItShows({ rent, beds, theirs }: { rent: number; beds: number; theirs: number }): HowItShows {
  if (!beds) return { shown: "line", note: "Full right now", fits: false, why: "No open bed. It drops to one short line until you open one." }
  const over = rent - theirs
  if (over <= 0) return { shown: "large", note: over ? `${formatPeso(-over)} under their rent` : "Right on their rent", fits: true, why: "" }
  const note = `${formatPeso(over)} over their rent`
  if (over < theirs * FAR_OVER) {
    return { shown: "medium", note, fits: false, why: "A little over. It still shows, but smaller, after the rooms that fit." }
  }
  return { shown: "line", note, fits: false, why: "Over by too much. It drops to one short line, after everything that fits." }
}
