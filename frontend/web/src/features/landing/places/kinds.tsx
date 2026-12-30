import { useLayoutEffect, useRef } from "react"
import { LineHouse } from "@/components/common/line-house"
import { PROPERTY_TYPES, PROPERTY_TYPE_ORDER } from "@/constants/listing"
import { TypeDrawing } from "@/features/listings/type-drawings"
import type { PropertyType } from "@/types"
import { useAnswers, useResults } from "../needs-context"
import { useHas3D, useSpot } from "../scene-board"

const KINDS: Array<{ id: PropertyType | "all"; label: string }> = [
  { id: "all", label: "Everything" },
  ...PROPERTY_TYPE_ORDER.map((id) => ({ id, label: PROPERTY_TYPES[id].plural })),
]

/**
 * The eight kinds of place, and everything together. The chosen one is dark: a dark copy of the
 * whole row lies on top, cut down to that one label, so the words change colour exactly at the
 * edge while the cut slides along.
 */
export function Kinds() {
  const { kind, setKind } = useAnswers()
  const { status, fitCounts } = useResults()
  const row = useRef<HTMLDivElement>(null)
  const dark = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const chosen = kind ?? "all"
  const has3D = useHas3D()
  useSpot("kinds", () => row.current && canvas.current && { row: row.current, canvas: canvas.current, chosen })

  useLayoutEffect(() => {
    const [box, copy] = [row.current, dark.current]
    if (!box || !copy) return
    const cut = () => {
      const label = box.querySelector<HTMLElement>('[aria-pressed="true"] .l-kind-label')
      if (!label) return
      const [outer, inner] = [box.getBoundingClientRect(), label.getBoundingClientRect()]
      const sides = [inner.top - outer.top, outer.right - inner.right, outer.bottom - inner.bottom, inner.left - outer.left]
      copy.style.clipPath = `inset(${sides.map((side) => `${side.toFixed(1)}px`).join(" ")} round 8px)`
    }
    // It calls back once straight away, before the next paint.
    const sizes = new ResizeObserver(cut)
    sizes.observe(box)
    return () => sizes.disconnect()
  }, [chosen])

  return (
    <div ref={row} className="l-kinds" role="group" aria-label="Kind of place">
      {KINDS.map(({ id, label }) => {
        const fits = fitCounts[id]
        return (
          <button
            key={id}
            type="button"
            className="l-kind"
            aria-pressed={chosen === id}
            data-kind={id}
            data-none={status === "ready" && fits === 0}
            onClick={() => setKind(id === "all" ? null : id)}
          >
            <span className="l-kind-drawing" aria-hidden="true">
              {id === "all" ? <LineHouse lit={fits > 0} className="h-full" /> : <TypeDrawing type={id} open={fits} className="h-full" />}
            </span>
            <span className="l-kind-label">{label}</span>
            <span className="l-kind-count">{status === "ready" && `${fits} ${fits === 1 ? "fits" : "fit"}`}</span>
          </button>
        )
      })}
      {has3D && <canvas ref={canvas} className="l-model" aria-hidden="true" />}
      <div ref={dark} className="l-kinds-dark" aria-hidden="true">
        {KINDS.map(({ id, label }) => (
          <span key={id} className="l-kind">
            <span className="l-kind-drawing" />
            <span className="l-kind-label">{label}</span>
            <span className="l-kind-count" />
          </span>
        ))}
      </div>
    </div>
  )
}
