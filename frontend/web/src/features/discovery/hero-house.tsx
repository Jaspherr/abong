import { useEffect, useRef } from "react"
import { TypeDrawing } from "@/features/listings/type-drawings"

/** How far the rooms move behind the front of the house, in pixels on screen, with the pointer at either edge. */
const DEPTH_PX = 4

/** The hero's drawing. As the pointer crosses the section around it, the rooms shift a little behind the front. */
export function HeroHouse({ open, className }: { open: number; className?: string }) {
  const frame = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const svg = frame.current?.querySelector("svg")
    const area = svg?.closest("section")
    if (!svg || !area) return
    const layers = svg.querySelectorAll<SVGGElement>("[data-depth]")
    const still = window.matchMedia("(prefers-reduced-motion: reduce)")
    let drawingUnits = 0

    const shift = (by: number) => {
      for (const layer of layers) layer.style.transform = by ? `translateX(${by}px)` : ""
    }
    const measure = () => {
      drawingUnits = still.matches ? 0 : DEPTH_PX / (svg.getScreenCTM()?.a || Infinity)
    }
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return
      if (!drawingUnits) measure()
      shift((event.clientX / window.innerWidth - 0.5) * 2 * drawingUnits)
    }
    const rest = () => {
      drawingUnits = 0
      shift(0)
    }

    area.addEventListener("pointermove", follow)
    area.addEventListener("pointerleave", rest)
    return () => {
      area.removeEventListener("pointermove", follow)
      area.removeEventListener("pointerleave", rest)
    }
  }, [])

  return (
    <div ref={frame} className={className}>
      <TypeDrawing type="boarding-house" open={open} arrives className="size-full [&_[data-depth]]:transition-transform [&_[data-depth]]:duration-300" />
    </div>
  )
}
