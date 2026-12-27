import { useRef } from "react"

/**
 * For a dialog opened from code, which has no trigger to return focus to. Spread the result on its
 * content: focus goes back to `opener`, or to whatever had it when the dialog opened. If that's gone
 * by then, such as an item that left a queue, it goes to the page's main region.
 */
export function useReturnFocus(opener?: () => HTMLElement | null) {
  const before = useRef<Element | null>(null)
  return {
    onOpenAutoFocus: () => {
      before.current = document.activeElement
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault()
      const target = opener ? opener() : before.current
      if (target instanceof HTMLElement && target !== document.body) target.focus({ preventScroll: true })
      if (document.activeElement === document.body) document.getElementById("main")?.focus({ preventScroll: true })
    },
  }
}
