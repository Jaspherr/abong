import { useEffect, useRef, useState } from "react"

/** Which decision is waiting for its note. Cancelling puts focus back on the button that opened it. */
export function useNoteStep<TDecision extends string>() {
  const [asking, setAsking] = useState<TDecision | null>(null)
  const cancelled = useRef<TDecision | null>(null)
  const actions = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (asking || !cancelled.current) return
    actions.current?.querySelector<HTMLElement>(`[data-decision="${cancelled.current}"]`)?.focus()
    cancelled.current = null
  }, [asking])

  return {
    asking,
    ask: setAsking,
    close: () => setAsking(null),
    cancel: () => {
      cancelled.current = asking
      setAsking(null)
    },
    /** Goes on the element around the decision buttons, each marked with `data-decision`. */
    actions,
  }
}
