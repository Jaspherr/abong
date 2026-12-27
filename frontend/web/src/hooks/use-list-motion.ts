import { useLayoutEffect, useRef } from "react"

const MOVE_MS = 200
/** On-screen movement: gentle at both ends. */
const MOVE_EASING = "cubic-bezier(0.77, 0, 0.175, 1)"
const ENTER_EASING = "cubic-bezier(0.23, 1, 0.32, 1)"

/**
 * Slides a list's items to their new places when `order` changes. New items, and items coming from
 * more than a screen away, fade in instead. The list has to be positioned, so places are measured from it.
 */
export function useListMotion<T extends HTMLElement>(order: string) {
  const listRef = useRef<T>(null)
  const places = useRef(new Map<Element, { x: number; y: number }>())
  const shownOrder = useRef(order)

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) {
      places.current.clear()
      return
    }
    const measure = () => new Map([...list.children].map((item) => [item, { x: (item as HTMLElement).offsetLeft, y: (item as HTMLElement).offsetTop }]))

    const before = places.current
    const after = measure()
    places.current = after

    if (shownOrder.current !== order && before.size && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const { top } = list.getBoundingClientRect()
      const onScreen = (y: number, height: number) => top + y + height > 0 && top + y < window.innerHeight
      for (const [item, to] of after) {
        const { offsetHeight } = item as HTMLElement
        if (!onScreen(to.y, offsetHeight)) continue
        const from = before.get(item)
        if (!from || !onScreen(from.y, offsetHeight)) {
          item.animate({ opacity: [0, 1] }, { duration: MOVE_MS, easing: ENTER_EASING })
        } else if (from.x !== to.x || from.y !== to.y) {
          item.animate({ transform: [`translate(${from.x - to.x}px, ${from.y - to.y}px)`, "none"] }, { duration: MOVE_MS, easing: MOVE_EASING })
        }
      }
    }
    shownOrder.current = order

    // A resize moves items too. That isn't a change of order, so it's only noted.
    const observer = new ResizeObserver(() => {
      places.current = measure()
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [order])

  return listRef
}
