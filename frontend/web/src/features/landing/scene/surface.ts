/**
 * Asks for the graphics card quietly, so a computer that can't draw the keys gets the still picture and
 * no errors. There is no three.js in here: a browser that says no never downloads it.
 */
export function openSurface() {
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    depth: true,
    stencil: false,
    powerPreference: "high-performance",
    // Drawn by the processor alone, this would slow the whole page down.
    failIfMajorPerformanceCaveat: true,
  })
  return context && { canvas, context, close: () => context.getExtension("WEBGL_lose_context")?.loseContext() }
}
export type Surface = NonNullable<ReturnType<typeof openSurface>>
