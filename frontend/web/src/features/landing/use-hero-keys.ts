import { useEffect, useRef, useState } from "react"
import type { KeyCuts } from "@/lib/key-cuts"
import { useReducedMotion } from "./motion/reduced-motion"
import type { HeroKeys, SceneState } from "./scene/hero-keys"

/**
 * The keys in the hero. A still picture shows until the 3D ones are ready, which are loaded after the
 * page has been painted. Where they can't be drawn, the picture stays.
 */
export function useHeroKeys(cuts: KeyCuts) {
  const hero = useRef<HTMLElement>(null)
  const place = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLImageElement>(null)
  const shadowCanvas = useRef<HTMLCanvasElement>(null)
  const keysCanvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<SceneState>("still")
  const still = useReducedMotion()

  const keys = useRef<HeroKeys | null>(null)
  const latestCuts = useRef(cuts)
  useEffect(() => {
    latestCuts.current = cuts
    keys.current?.cut(cuts)
  }, [cuts])

  useEffect(() => {
    const leave = new AbortController()
    const { signal } = leave
    const start = async () => {
      const { startHeroKeys } = await import("./scene/hero-keys")
      if (signal.aborted) return
      const header = document.querySelector<HTMLElement>(".l-header")
      const started = await startHeroKeys({
        place: place.current!,
        picture: picture.current!,
        shadowCanvas: shadowCanvas.current!,
        keysCanvas: keysCanvas.current!,
        surfaces: [hero.current!, ...(header ? [header] : [])],
        cuts: latestCuts.current,
        still,
        onState: setState,
        signal,
      })
      if (signal.aborted) return
      keys.current = started
      started?.cut(latestCuts.current)
    }
    const frame = requestAnimationFrame(() => {
      start().catch((error: unknown) => {
        if (!signal.aborted) console.warn("The 3D keys couldn't start, so the still picture stays.", error)
      })
    })
    return () => {
      cancelAnimationFrame(frame)
      leave.abort()
      keys.current = null
      setState("still")
    }
  }, [still])

  return [state, { hero, place, picture, shadowCanvas, keysCanvas }] as const
}
