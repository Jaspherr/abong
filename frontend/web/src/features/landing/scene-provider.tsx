import { useMemo, useRef, useState, type ReactNode } from "react"
import { SceneBoard, SceneContext, type SceneStatus, useSpot } from "./scene-board"

/** The canvas that moves down the page with the renter's key. */
function TravellingKey() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useSpot("travel", () => canvas.current && { canvas: canvas.current })
  return <canvas ref={canvas} className="l-travelling-key print:hidden" aria-hidden="true" />
}

/** Lets the sections and the 3D scene find each other. The scene itself is loaded and started by the hero. */
export function SceneProvider({ className, children, ...page }: { className: string; "data-entrance": boolean | "early"; children: ReactNode }) {
  const [board] = useState(() => new SceneBoard())
  const [status, setStatus] = useState<SceneStatus>(() => ("WebGL2RenderingContext" in window ? "starting" : "off"))
  const link = useMemo(() => ({ board, status, setStatus }), [board, status])
  const has3D = status !== "off"
  return (
    <SceneContext value={link}>
      <div className={className} data-3d={has3D} data-models={status} {...page}>
        {children}
        {has3D && <TravellingKey />}
      </div>
    </SceneContext>
  )
}
