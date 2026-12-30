/// <reference lib="dom" />
import type { Page } from "@playwright/test"
import type { Object3D, Scene, WebGLRenderer } from "three"

/** What tests can see of the 3D scene: three.js tells developer tools about every scene and renderer it makes. */
export interface Three {
  /** The page's own scene. The light is worked out in small ones that don't count. */
  scene: () => Scene
  renderer: () => WebGLRenderer
  named: (name: string) => Object3D
  /** Where a point in the scene shows in the window. */
  project: (point: { x: number; y: number; z: number }) => [x: number, y: number]
}
declare global {
  interface Window {
    three: Three
  }
}

/** Runs in the page before anything else. */
export function watchThree() {
  const seen: (Scene | WebGLRenderer)[] = []
  const tools = new EventTarget()
  tools.addEventListener("observe", (event) => seen.push((event as CustomEvent<Scene | WebGLRenderer>).detail))
  Object.assign(window, { __THREE_DEVTOOLS__: tools })
  const isScene = (thing: Scene | WebGLRenderer): thing is Scene => "isScene" in thing
  const scene = () => {
    const found = seen.findLast((thing) => isScene(thing) && thing.getObjectByName("key set"))
    if (!found) throw new Error("There is no 3D on this page")
    return found as Scene
  }
  window.three = {
    scene,
    renderer: () => seen.findLast((thing) => !isScene(thing)) as WebGLRenderer,
    named: (name) => {
      const found = scene().getObjectByName(name)
      if (!found) throw new Error(`Nothing in the scene is called "${name}"`)
      return found
    },
    project: ({ x, y, z }) => {
      const distance = innerHeight / 2 / Math.tan((13 * Math.PI) / 180)
      const scale = distance / (distance - z)
      return [document.documentElement.clientWidth / 2 + x * scale, innerHeight / 2 - y * scale]
    },
  }
}

export const canDraw = (page: Page) =>
  page.evaluate(() => document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true }) !== null)
export const NO_CARD = "This computer has no graphics card for the browser to use"
