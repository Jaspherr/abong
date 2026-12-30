import { useEffect, useRef, useState } from "react"
import type { KeyCuts } from "@/lib/key-cuts"
import { useReducedMotion } from "./motion/reduced-motion"
import type { SceneState } from "./scene/hero-keys"
import type { LandingScene } from "./scene/landing-scene"
import { openSurface } from "./scene/surface"
import { useLandingScene } from "./scene-board"

/** Resolves when frames come on time again, so the page and the graphics card have caught up. A slow one gets 1.5 seconds. */
const caughtUp = () =>
  new Promise<void>((resolve) => {
    const start = performance.now()
    let [last, onTime] = [start, 0]
    const frame = () => {
      const now = performance.now()
      onTime = now - last < 30 ? onTime + 1 : 0
      last = now
      if (onTime >= 8 || now - start > 1500) resolve()
      else requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })

const afterNextPaint = (run: () => void) => requestAnimationFrame(() => window.setTimeout(run))

/**
 * The keys in the hero, and with them everything 3D further down. A still picture shows until the keys
 * are ready, which are loaded after the page has been painted. Where they can't be drawn, the picture
 * stays and every section shows its flat version.
 */
export function useHeroKeys(cuts: KeyCuts) {
  const hero = useRef<HTMLElement>(null)
  const place = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLImageElement>(null)
  const shadowCanvas = useRef<HTMLCanvasElement>(null)
  const keysCanvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<SceneState>("still")
  const still = useReducedMotion()
  const { board, setStatus } = useLandingScene()

  const running = useRef<LandingScene | null>(null)
  const latestCuts = useRef(cuts)
  const cutting = useRef(false)
  useEffect(() => {
    latestCuts.current = cuts
    if (cutting.current) return
    cutting.current = true
    // Cutting teeth takes a slow phone a while, so the number that was changed is shown first.
    afterNextPaint(() => {
      cutting.current = false
      running.current?.cut(latestCuts.current)
    })
  }, [cuts])

  useEffect(() => {
    const leave = new AbortController()
    const { signal } = leave
    const start = async () => {
      // The first screen comes first. While the graphics card is still busy with that, asking for it holds up the page.
      await picture.current?.decode().catch(() => null)
      await caughtUp()
      if (signal.aborted) return
      const surface = openSurface()
      if (!surface) return setStatus("off")
      const { startLandingScene } = await import("./scene/landing-scene").catch((error: unknown) => {
        surface.close()
        throw error
      })
      if (signal.aborted) return surface.close()
      const header = document.querySelector<HTMLElement>(".l-header")
      const started = await startLandingScene({
        surface,
        board,
        place: place.current!,
        picture: picture.current!,
        shadowCanvas: shadowCanvas.current!,
        keysCanvas: keysCanvas.current!,
        surfaces: [hero.current!, ...(header ? [header] : [])],
        cuts: latestCuts.current,
        still,
        onState: setState,
        onBuilt: () => setStatus("on"),
        onBroken: () => setStatus("off"),
        signal,
      })
      if (signal.aborted) return
      running.current = started
      started?.cut(latestCuts.current)
    }
    start().catch((error: unknown) => {
      if (signal.aborted) return
      console.warn("The 3D keys couldn't start, so the still picture stays.", error)
      setStatus("off")
    })
    return () => {
      leave.abort()
      running.current = null
      setState("still")
    }
  }, [still, board, setStatus])

  return [state, { hero, place, picture, shadowCanvas, keysCanvas }] as const
}
