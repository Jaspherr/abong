import {
  type Camera,
  Color,
  type ColorRepresentation,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  type MeshStandardMaterial,
  NeutralToneMapping,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
  type WebGLRenderTarget,
} from "three"
import { disposeTree, photoStudio, YELLOW } from "./materials"
import { abs, lerp, max, min, PI, round } from "./maths"
import type { Surface } from "./surface"

/** Where the sun stands, seen from whatever it lights. */
export const SUN = { x: -0.5, y: 0.72, z: 1 }
/** The warm light the metal is shown in. Paper models have their own. */
export const STUDIO: Light = { sun: SUN, power: 2.1, sky: 0.5, ground: YELLOW, colour: 0xfffaf0 }
/** Paper models stay white whatever the page's colour is. */
const WHITE_ROOM = "#eef0f4"
const FIELD_OF_VIEW = 26
/** Nothing has moved and nobody has touched the page for this long: the idle sway stops too. */
const ASLEEP_AFTER = 20_000

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Light {
  sun: { x: number; y: number; z: number }
  power: number
  /** The light from everywhere else, and the colour the ground gives back. */
  sky: number
  ground: ColorRepresentation
  colour: ColorRepresentation
}

/** Something to draw: which part of the window, what is in it, and how it is lit. */
export interface View {
  box: Box
  groups: Object3D[]
  /** Where the sun looks, and how far around that point it has to reach. */
  centre: Vector3
  reach: number
  light?: Light
  /** How far behind the page the wall is that the shadows fall on, or nothing for none, and how dark and soft they are. */
  wallZ?: number
  shade?: number
  softness: number
  /** On anything but the yellow, a shadow has a colour of its own. */
  shadowColour?: ColorRepresentation
  /** Its own camera, for models without perspective. */
  camera?: Camera
  /** The shadows were just worked out for another view. */
  reuseShadows?: boolean
  /** Soft enough not to need smoother edges. */
  plain?: boolean
  /** Takes the finished picture: where it is in `source`, and its size in the screen's own pixels. */
  paint: (source: HTMLCanvasElement, y: number, width: number, height: number, screenWidth: number, screenHeight: number) => void
}

interface StageOptions {
  still: boolean
  /** The browser took the graphics card away, or gave it back. */
  onLost: () => void
  onRestored: () => void
}

/** A shadow on a coloured wall is that colour, deeper. */
function shadowColour() {
  const wall = new Color(YELLOW)
  return new Color(wall.r * wall.r * 0.5, wall.g * wall.g * 0.5, wall.b * wall.b * 0.5)
}

export type Stage = ReturnType<typeof createStage>

/**
 * One renderer for the whole page. It draws into canvases that are part of the page, so nothing lags
 * behind the scroll, and only when something moves. One unit is one CSS pixel on the page's surface.
 */
export function createStage({ canvas: surface, context }: Surface, { still, onLost, onRestored }: StageOptions) {
  const small = window.matchMedia("(max-width: 700px)").matches || window.matchMedia("(pointer: coarse)").matches
  const renderer = new WebGLRenderer({ canvas: surface, context, antialias: true, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  renderer.toneMapping = NeutralToneMapping
  renderer.autoClear = false
  renderer.setPixelRatio(1)

  const scene = new Scene()
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 10, 9000)
  const sun = new DirectionalLight(0xfffaf0, 2.1)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048)
  sun.shadow.blurSamples = 12
  sun.shadow.intensity = 0.78
  sun.shadow.bias = -0.0005
  const onYellow = shadowColour()
  const shadow = new ShadowMaterial({ transparent: true, opacity: 0.3, color: onYellow })
  const wall = new Mesh(new PlaneGeometry(1, 1), shadow)
  wall.receiveShadow = true
  const sky = new HemisphereLight(0xffffff, new Color(YELLOW), 0.5)
  scene.add(sun, sun.target, sky, wall)

  let studio: WebGLRenderTarget | null = null
  let whiteRoom: WebGLRenderTarget | null = null
  /** What paper models are made of. */
  const paper = new Set<MeshStandardMaterial>()
  scene.environmentIntensity = 0.92
  const light = async () => {
    studio?.dispose()
    studio = await photoStudio(renderer)
    scene.environment = studio.texture
  }
  const lightPaper = async () => {
    whiteRoom?.dispose()
    whiteRoom = await photoStudio(renderer, WHITE_ROOM)
    for (const material of paper) material.envMap = whiteRoom.texture
  }
  /** Lights a material by a plain white room instead of the yellow page. */
  const inWhiteRoom = <T extends MeshStandardMaterial>(material: T, strength: number) => {
    material.envMap = whiteRoom?.texture ?? null
    material.envMapIntensity = strength
    paper.add(material)
    material.addEventListener("dispose", () => paper.delete(material))
    return material
  }

  /* ---------- the window ---------- */
  const size = { width: 1, height: 1, distance: 1 }
  const measure = () => {
    size.width = document.documentElement.clientWidth
    size.height = window.innerHeight
    size.distance = size.height / 2 / Math.tan((FIELD_OF_VIEW * PI) / 360)
    camera.aspect = size.width / size.height
    camera.position.set(0, 0, size.distance)
    camera.far = size.distance + 2600
    camera.near = max(10, size.distance - 1500)
    camera.updateProjectionMatrix()
  }
  measure()
  /** The point `z` above the page that shows at this place in the window. */
  const at = (x: number, y: number, z = 0) => {
    const share = (size.distance - z) / size.distance
    return new Vector3((x - size.width / 2) * share, (size.height / 2 - y) * share, z)
  }
  /** Where a point shows in the window. */
  const onScreen = (point: Vector3) => {
    const scale = size.distance / (size.distance - point.z)
    return { x: size.width / 2 + point.x * scale, y: size.height / 2 - point.y * scale }
  }
  const pixelRatio = () => min(2, max(1, window.devicePixelRatio || 1))

  /* ---------- drawing ---------- */
  const groups = new Set<Object3D>()
  const add = (group: Object3D) => {
    groups.add(group)
    scene.add(group)
  }
  const remove = (group: Object3D) => {
    groups.delete(group)
    scene.remove(group)
  }
  let [surfaceWidth, surfaceHeight] = [0, 0]

  /** Draws a view. False when there is nothing of it to see. */
  const draw = (view: View) => {
    const { box, centre, reach, light: from = STUDIO, shade = 0 } = view
    const [width, height] = [box.right - box.left, box.bottom - box.top]
    if (width <= 0 || height <= 0 || box.bottom < -4 || box.top > size.height + 4 || box.right < -4 || box.left > size.width + 4) return false

    // Small pictures on ordinary screens are drawn larger and scaled down, for smoother edges.
    const ratio = pixelRatio()
    const area = width * height * ratio * ratio
    const sharper = view.plain || ratio >= 1.6 ? 1 : area < 700_000 ? 2 : area * 2.25 < 2_600_000 ? 1.5 : 1
    const [screenWidth, screenHeight] = [round(width * ratio), round(height * ratio)]
    const [drawnWidth, drawnHeight] = [round(screenWidth * sharper), round(screenHeight * sharper)]
    if (drawnWidth > surfaceWidth || drawnHeight > surfaceHeight) {
      surfaceWidth = max(surfaceWidth, drawnWidth)
      surfaceHeight = max(surfaceHeight, drawnHeight)
      renderer.setSize(surfaceWidth, surfaceHeight, false)
    }

    for (const group of groups) group.visible = view.groups.includes(group)
    sun.position.set(centre.x + from.sun.x * reach * 3, centre.y + from.sun.y * reach * 3, centre.z + from.sun.z * reach * 3)
    sun.intensity = from.power
    sun.color.set(from.colour)
    sky.intensity = from.sky
    sky.groundColor.set(from.ground)
    sun.target.position.copy(centre)
    sun.target.updateMatrixWorld()
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * 0.4, far: reach * 8 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = reach * 0.0022
    sun.shadow.radius = view.softness
    // Even while its shadow can't be seen: without a wall behind the models, soft shadows lose their edges.
    wall.visible = view.wallZ !== undefined
    wall.position.set(centre.x, centre.y, view.wallZ ?? 0)
    wall.scale.setScalar(reach * 3.4)
    shadow.opacity = shade
    shadow.color.set(view.shadowColour ?? onYellow)

    if (!view.camera) camera.setViewOffset(size.width, size.height, box.left, box.top, width, height)
    renderer.setViewport(0, 0, drawnWidth, drawnHeight)
    renderer.setScissor(0, 0, drawnWidth, drawnHeight)
    renderer.setScissorTest(true)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.shadowMap.autoUpdate = !view.reuseShadows
    renderer.render(scene, view.camera ?? camera)
    renderer.shadowMap.autoUpdate = true
    // The page hears about a lost graphics card a moment later. An empty picture mustn't take the place of the last one.
    if (context.isContextLost()) return false
    view.paint(surface, surfaceHeight - drawnHeight, drawnWidth, drawnHeight, screenWidth, screenHeight)
    camera.clearViewOffset()
    return true
  }

  /* ---------- the loop: each part says whether it is still moving, and when all are still it stops ---------- */
  const parts = new Set<(seconds: number) => boolean>()
  const listeners = new AbortController()
  const { signal } = listeners
  let frame = 0
  let last = 0
  let quietFrames = 0
  let paused = document.hidden
  let lost = false
  let redraw = false
  let scrolledTo = window.scrollY
  let lastTouched = performance.now()
  /** How fast the page is scrolling, in pixels for each sixtieth of a second. */
  let scrollSpeed = 0

  const kick = () => {
    if (frame || paused || lost || signal.aborted) return
    if (!last || performance.now() - last > 200) last = performance.now() - 16
    frame = requestAnimationFrame(loop)
  }
  function loop(now: number) {
    frame = 0
    if (paused || lost) return
    // After a longer wait it goes on from where it was, instead of jumping ahead.
    const seconds = min(0.1, (now - last) / 1000 || 0.016)
    last = now
    const moved = window.scrollY - scrolledTo
    scrolledTo = window.scrollY
    // Without motion nothing swings on after the page has stopped, and a jump to somewhere else isn't a movement at all.
    scrollSpeed = still || abs(moved) > size.height * 0.6 ? 0 : lerp(scrollSpeed, moved / max(1, seconds * 60), 0.35)
    if (abs(scrollSpeed) < 0.02) scrollSpeed = 0
    let busy = redraw || moved !== 0 || scrollSpeed !== 0
    redraw = false
    for (const part of parts) if (part(seconds)) busy = true
    quietFrames = busy ? 0 : quietFrames + 1
    if (quietFrames < 3) kick()
  }
  /** Draws once more, even if nothing moves. */
  const refresh = () => {
    redraw = true
    kick()
  }
  const asleep = () => performance.now() - lastTouched > ASLEEP_AFTER

  for (const event of ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"]) {
    window.addEventListener(
      event,
      () => {
        const wake = asleep() || event === "scroll"
        lastTouched = performance.now()
        if (wake) kick()
      },
      { passive: true, capture: true, signal },
    )
  }
  window.addEventListener(
    "resize",
    () => {
      measure()
      refresh()
    },
    { signal },
  )
  document.addEventListener(
    "visibilitychange",
    () => {
      paused = document.hidden
      if (paused) return
      scrolledTo = window.scrollY
      refresh()
    },
    { signal },
  )
  surface.addEventListener(
    "webglcontextlost",
    (event) => {
      // Without this the browser never gives it back.
      event.preventDefault()
      lost = true
      onLost()
    },
    { signal },
  )
  surface.addEventListener(
    "webglcontextrestored",
    async () => {
      await light()
      if (whiteRoom) await lightPaper()
      if (signal.aborted || context.isContextLost()) return
      lost = false
      onRestored()
      refresh()
    },
    { signal },
  )

  return {
    size,
    still,
    signal,
    at,
    onScreen,
    pixelRatio,
    small,
    add,
    remove,
    inWhiteRoom,
    draw,
    kick,
    refresh,
    asleep,
    scrollSpeed: () => scrollSpeed,
    /** Runs on every frame while anything moves. */
    onFrame: (part: (seconds: number) => boolean) => {
      parts.add(part)
      kick()
    },
    /** Sets up everything the metal reflects. Needed once, before the first picture. */
    light,
    /** The same for paper models, before the first of them is made. */
    lightPaper,
    /** Gets the surfaces of everything, or of one model, ready in the background, so its first picture doesn't hold up the page. */
    prepare: (model?: Object3D) => {
      if (model) model.visible = true
      return renderer.compileAsync(model ?? scene, camera, scene)
    },
    dispose: () => {
      listeners.abort()
      cancelAnimationFrame(frame)
      parts.clear()
      disposeTree(scene)
      sun.dispose()
      studio?.dispose()
      whiteRoom?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
