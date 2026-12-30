import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  Texture,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three"
import { abs } from "./maths"

/** The page's yellow and ink, as in landing.css. The keys reflect one and are enamelled in the other. */
export const YELLOW = "#ffcf24"
export const INK = "#14161f"

/** What the generator is told to draw is only made ready, in the background. */
async function rehearse(renderer: WebGLRenderer, generate: (generator: PMREMGenerator) => WebGLRenderTarget) {
  const ready = new Map<unknown, Promise<unknown>>()
  const render: WebGLRenderer["render"] = (scene, camera) => {
    const what = scene instanceof Mesh ? scene.material : scene
    if (!ready.has(what)) ready.set(what, renderer.compileAsync(scene, camera))
  }
  const generator = new PMREMGenerator(Object.create(renderer, { render: { value: render } }))
  const target = generate(generator)
  await Promise.all(ready.values())
  return () => {
    target.dispose()
    generator.dispose()
  }
}

/** The light: a small photo studio, with the page's own yellow bouncing up from below, or another colour. */
export async function photoStudio(renderer: WebGLRenderer, bounce = YELLOW) {
  const studio = new Scene()
  studio.background = new Color("#a9adb6")
  const card = (colour: string, strength: number, x: number, y: number, z: number, width: number, height: number) => {
    const panel = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(strength), side: 2 }))
    panel.position.set(x, y, z)
    panel.lookAt(0, 0, 0)
    studio.add(panel)
  }
  card("#ffffff", 7, -5, 5, 5, 5, 3.4)
  card("#ffffff", 8, 6.4, 2.4, 2.2, 0.9, 7)
  card("#fff3dc", 3, 1, 7, -3, 7, 2)
  card("#14161f", 1, 2.6, 0.2, 7, 2.6, 6)
  card("#14161f", 1, -7, -1.5, 0.5, 5, 5)
  card("#262a35", 1, 0, 1.5, -7, 9, 5)
  card(bounce, 0.9, 0, -5.8, 1, 13, 7)
  card(bounce, 0.6, -2.4, -4.4, 5.6, 4, 2)
  card("#ffffff", 2.6, -1.6, 0.9, 8, 3.4, 1.7)
  const generate = (generator: PMREMGenerator) => generator.fromScene(studio, 0.012)
  const forget = await rehearse(renderer, generate)
  const generator = new PMREMGenerator(renderer)
  const target = generate(generator)
  generator.dispose()
  forget()
  disposeTree(studio)
  return target
}

/** The same "random" numbers every time, so the metal is scratched the same way on every visit. */
function repeatable(seed: number) {
  let last = seed
  return () => ((last = (last * 16807) % 2147483647) - 1) / 2147483646
}

/** Draws something on a canvas and uses it as a surface. */
export function drawnTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext("2d")!)
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

/** Fine brush lines all one way, and a few curved scratches. */
function brushedMetal() {
  const size = 512
  const random = repeatable(91)
  const texture = drawnTexture(size, size, (context) => {
    context.fillStyle = "#8c8c8c"
    context.fillRect(0, 0, size, size)
    for (let i = 0; i < 2600; i++) {
      const grey = 90 + random() * 110
      context.strokeStyle = `rgba(${grey},${grey},${grey},${0.05 + random() * 0.13})`
      context.lineWidth = 0.4 + random() * 1.1
      const [x, y, length, slant] = [random() * size, random() * size, 30 + random() * 200, (random() - 0.5) * 7]
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(x + slant, y + length)
      context.stroke()
    }
    for (let i = 0; i < 46; i++) {
      context.strokeStyle = `rgba(235,235,235,${0.1 + random() * 0.25})`
      context.lineWidth = 0.5
      const [x, y, turn, length] = [random() * size, random() * size, random() * 6.3, 14 + random() * 60]
      const [across, down] = [Math.cos(turn) * length, Math.sin(turn) * length]
      context.beginPath()
      context.moveTo(x, y)
      context.quadraticCurveTo(x + across * 0.5 + 4, y + down * 0.5, x + across, y + down)
      context.stroke()
    }
  })
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

export type Materials = ReturnType<typeof createMaterials>

export function createMaterials() {
  const brushed = brushedMetal()
  const metal = { metalness: 1, roughnessMap: brushed, bumpMap: brushed, bumpScale: 0.35 }
  const yellow = new Color(YELLOW)
  return {
    steel: new MeshPhysicalMaterial({ color: 0xe4e7eb, roughness: 0.4, ...metal }),
    brass: new MeshPhysicalMaterial({ color: 0xd2a552, roughness: 0.44, ...metal }),
    wire: new MeshStandardMaterial({ color: 0xdfe2e6, metalness: 1, roughness: 0.17 }),
    enamel: new MeshPhysicalMaterial({
      color: new Color(INK).lerp(new Color("#000"), 0.1),
      roughness: 0.42,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
    }),
    logo: new MeshPhysicalMaterial({
      color: yellow,
      emissive: yellow.clone().multiplyScalar(0.16),
      roughness: 0.4,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    }),
    /** A price tag, in the page's yellow or white. */
    card: new MeshPhysicalMaterial({ color: yellow, roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    slot: new MeshStandardMaterial({ color: 0x07080b, roughness: 0.9 }),
  }
}

/**
 * Real metal is never perfectly flat. Bending the normals of the flat faces a little lets a
 * reflection roll across them.
 */
export function pillow(geometry: BufferGeometry, bend: number, centreX = 0, centreY = 0, bendY = bend) {
  const { position, normal } = geometry.attributes
  const bent = new Vector3()
  for (let i = 0; i < position.count; i++) {
    if (abs(normal.getZ(i)) < 0.86) continue
    bent.set(normal.getX(i) + (position.getX(i) - centreX) * bend, normal.getY(i) + (position.getY(i) - centreY) * bendY, normal.getZ(i)).normalize()
    normal.setXYZ(i, bent.x, bent.y, bent.z)
  }
  normal.needsUpdate = true
  return geometry
}

/** Everything in it throws a shadow and takes one. */
export function solid<T extends Object3D>(object: T) {
  object.traverse((part) => {
    if (part instanceof Mesh) part.castShadow = part.receiveShadow = true
  })
  return object
}

/** Gives back the memory of everything in a model or scene. */
export function disposeTree(root: Object3D) {
  root.traverse((part) => {
    if (!(part instanceof Mesh)) return
    ;(part.geometry as BufferGeometry).dispose()
    for (const material of [part.material].flat()) {
      for (const value of Object.values(material)) if (value instanceof Texture) value.dispose()
      material.dispose()
    }
  })
}
