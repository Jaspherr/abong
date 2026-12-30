import type { View } from "./stage"

const painters = new WeakMap<HTMLCanvasElement, View["paint"]>()

function painter(canvas: HTMLCanvasElement): View["paint"] {
  const context = canvas.getContext("2d")!
  return (source, y, width, height, screenWidth, screenHeight) => {
    if (canvas.width !== screenWidth || canvas.height !== screenHeight) {
      canvas.width = screenWidth
      canvas.height = screenHeight
    } else context.clearRect(0, 0, screenWidth, screenHeight)
    context.imageSmoothingQuality = "high"
    context.drawImage(source, 0, y, width, height, 0, 0, screenWidth, screenHeight)
    // What stood in for this until now can go.
    canvas.dataset.live ??= ""
  }
}

/** A canvas with a place of its own on the page, always drawn whole. */
export function pictureOf(canvas: HTMLCanvasElement) {
  let paint = painters.get(canvas)
  if (!paint) painters.set(canvas, (paint = painter(canvas)))
  return { box: canvas.getBoundingClientRect(), paint }
}

/** Whether any of it is in the window, or within `room` pixels of it. */
export const inWindow = ({ top, bottom }: { top: number; bottom: number }, room = 0) => bottom > -room && top < window.innerHeight + room

export interface Place {
  left: number
  top: number
  right: number
  bottom: number
}

/**
 * Moves a place up or down to the middle of the window. A picture drawn as if it stood there looks the
 * same wherever the page is scrolled to, so for people who ask for less motion it never has to change.
 */
export function centred({ left, right, top, bottom }: Place): Place {
  const height = bottom - top
  const to = (window.innerHeight - height) / 2
  return { left, right, top: to, bottom: to + height }
}
