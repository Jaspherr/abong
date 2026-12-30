import { ceil, clamp, floor, round } from "./maths"
import type { Box, Stage, View } from "./stage"

export type Layer = ReturnType<typeof createLayer>

/**
 * A see-through canvas over the whole hero. Only the part around the keys is drawn, and it's copied in
 * at exactly the right pixel, so there is no edge for the keys to be cut by.
 */
export function createLayer(stage: Stage, canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d")!
  let painted: [x: number, y: number, width: number, height: number] | null = null
  const corner = { x: 0, y: 0 }
  const box: Box = { left: 0, top: 0, right: 0, bottom: 0 }

  const wipe = () => {
    if (painted) context.clearRect(...painted)
    painted = null
  }
  const paint: View["paint"] = (source, y, width, height, screenWidth, screenHeight) => {
    wipe()
    context.imageSmoothingQuality = "high"
    context.drawImage(source, 0, y, width, height, corner.x, corner.y, screenWidth, screenHeight)
    painted = [corner.x, corner.y, screenWidth, screenHeight]
  }

  return {
    box,
    paint,
    wipe,
    /** Chooses the part to draw next: what `around` covers and some room, in whole pixels. */
    fit: (around: Box, room: number) => {
      const ratio = stage.pixelRatio()
      const place = canvas.getBoundingClientRect()
      const [width, height] = [round(canvas.offsetWidth * ratio), round(canvas.offsetHeight * ratio)]
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        painted = null
      }
      corner.x = clamp(floor((around.left - room - place.left) * ratio), 0, width)
      corner.y = clamp(floor((around.top - room - place.top) * ratio), 0, height)
      box.left = place.left + corner.x / ratio
      box.top = place.top + corner.y / ratio
      box.right = place.left + clamp(ceil((around.right + room - place.left) * ratio), 0, width) / ratio
      box.bottom = place.top + clamp(ceil((around.bottom + room - place.top) * ratio), 0, height) / ratio
    },
  }
}
