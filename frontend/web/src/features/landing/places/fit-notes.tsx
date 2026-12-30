import { Check, X } from "lucide-react"
import type { Fit } from "@/lib/fit"

/** What stands in the way, then what speaks for a place. Each has an icon, so colour never stands alone. */
export function FitNotes({ fit, most }: { fit: Fit; most?: number }) {
  const notes = [
    ...fit.problems.map((note) => ({ ...note, fits: false })),
    // The move-in amount has its own line on the card, so it isn't said twice.
    ...fit.reasons.filter(({ about }) => about !== "cash").map((note) => ({ ...note, fits: true })),
  ]
  return (
    <ul className="l-notes">
      {notes.slice(0, most).map(({ about, text, fits }) => (
        <li key={about} data-fits={fits}>
          <i aria-hidden="true">{fits ? <Check strokeWidth={3} /> : <X strokeWidth={3} />}</i>
          {text}
        </li>
      ))}
    </ul>
  )
}
