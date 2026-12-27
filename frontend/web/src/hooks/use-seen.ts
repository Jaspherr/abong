import { useEffect, useRef, useState } from "react"

/** Whether an element has been on screen yet, for something that plays once when it's first seen. */
export function useSeen<T extends Element>(threshold = 0.3) {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element || seen) return
    const observer = new IntersectionObserver((entries) => entries.at(-1)?.isIntersecting && setSeen(true), { threshold })
    observer.observe(element)
    return () => observer.disconnect()
  }, [seen, threshold])

  return [ref, seen] as const
}
