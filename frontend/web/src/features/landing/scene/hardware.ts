import {
  BoxGeometry,
  CatmullRomCurve3,
  type CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Path,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three"
import { drawnTexture, INK, type Materials, pillow, solid } from "./materials"
import { PI } from "./maths"

/* What the keys hang from, and what hangs beside them. Lengths are in key units. */

/** The same model in another metal. It shares its shape, so it costs next to nothing. */
export function inMetal(model: Object3D, metal: Material) {
  const copy = model.clone()
  copy.traverse((part) => {
    if (part instanceof Mesh) part.material = metal
  })
  return copy
}

export function sized(model: Object3D, scale: number) {
  const group = new Group()
  model.scale.setScalar(scale)
  group.add(model)
  return group
}

/** A round wooden peg, straight out of the wall. */
export function createPeg({ enamel }: Materials) {
  const outline = [
    [0, 0.6],
    [0.1, 0.6],
    [0.135, 0.575],
    [0.15, 0.53],
    [0.15, 0.47],
    [0.12, 0.44],
    [0.075, 0.42],
    [0.066, 0.36],
    [0.066, 0.06],
    [0.085, 0.03],
    [0.17, 0.018],
    [0.19, 0],
  ].map(([x, y]) => new Vector2(x, y))
  const knob = new Mesh(new LatheGeometry(outline, 40), enamel)
  knob.rotation.x = PI / 2
  const peg = new Group()
  peg.add(knob)
  return solid(peg)
}

/** How far the hook holds a ring off the wall. */
export const HOOK_DEPTH = 0.34

/** A steel hook on a small plate. The ring drops behind its tip. */
export function createHook({ steel, wire, slot }: Materials) {
  const [half, height] = [0.17, 0.36]
  const shape = new Shape()
  shape.moveTo(-half, -height + half)
  shape.absarc(0, -height + half, half, PI, 2 * PI, false)
  shape.lineTo(half, height - half)
  shape.absarc(0, height - half, half, 0, PI, false)
  shape.closePath()
  const plate = new Mesh(
    new ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.014, bevelSegments: 4, curveSegments: 28 }),
    steel,
  )
  plate.position.set(0, 0.2, 0.012)

  const bend = new CatmullRomCurve3(
    [
      [0.16, 0.05],
      [0.13, 0.13],
      [0.045, 0.21],
      [0, HOOK_DEPTH - 0.02],
      [0.03, HOOK_DEPTH + 0.1],
      [0.13, HOOK_DEPTH + 0.15],
      [0.23, HOOK_DEPTH + 0.155],
    ].map(([y, z]) => new Vector3(0, y, z)),
  )
  const arm = new Mesh(new TubeGeometry(bend, 60, 0.043, 16, false), wire)
  const tip = new Mesh(new SphereGeometry(0.062, 24, 16), wire)
  tip.position.copy(bend.getPoint(1))
  const screw = new Mesh(new CylinderGeometry(0.058, 0.062, 0.024, 28), wire)
  screw.rotation.x = PI / 2
  screw.position.set(0, 0.42, 0.064)
  const groove = new Mesh(new BoxGeometry(0.085, 0.012, 0.006), slot)
  groove.position.set(0, 0.42, 0.077)
  groove.rotation.z = 0.5
  const hook = new Group()
  hook.add(plate, arm, tip, screw, groove)
  return solid(hook)
}

const TAG = { width: 1.62, height: 0.98 }
/** The picture on a tag, in pixels. */
export const PRINT = { width: 768, height: 400 }
export const PRINT_FONTS = { price: '"Funnel Display Variable", sans-serif', words: '"Funnel Sans Variable", sans-serif' }

function tagBody() {
  const { width, height } = TAG
  const [half, round, shoulder] = [width / 2, 0.2, 0.3]
  const shape = new Shape()
  shape.moveTo(-half + round, -height)
  shape.lineTo(half - round, -height)
  shape.quadraticCurveTo(half, -height, half, -height + round)
  shape.lineTo(half, -0.32)
  shape.lineTo(shoulder, 0.16)
  shape.quadraticCurveTo(0, 0.3, -shoulder, 0.16)
  shape.lineTo(-half, -0.32)
  shape.lineTo(-half, -height + round)
  shape.quadraticCurveTo(-half, -height, -half + round, -height)
  const hole = new Path()
  hole.absarc(0, 0.04, 0.09, 0, PI * 2, true)
  shape.holes.push(hole)
  const body = new ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.026, bevelSegments: 4, curveSegments: 18 })
  body.translate(0, -0.04, -0.035)
  return pillow(body, 0.16, 0, -0.5)
}

/** A tag to write on. Give it a picture for its front, and one for its back if it turns over. */
export function createTag(material: Material, front: CanvasTexture, back?: CanvasTexture) {
  const paper = new PlaneGeometry(TAG.width - 0.12, 0.78)
  const side = (print: CanvasTexture) => {
    const mesh = new Mesh(paper, new MeshStandardMaterial({ map: print, transparent: true, roughness: 0.6 }))
    mesh.receiveShadow = true
    return mesh
  }
  const tag = new Group()
  const face = side(front)
  face.position.set(0, -0.58, 0.064)
  tag.add(solid(new Mesh(tagBody(), material)), face)
  if (back) {
    const reverse = side(back)
    reverse.rotation.y = PI
    reverse.position.set(0, -0.58, -0.064)
    tag.add(reverse)
  }
  return tag
}

/** The font has no peso sign, so it's a P with two bars, as everywhere on this page. Gives back where the amount starts. */
export function drawPeso(context: CanvasRenderingContext2D, x: number, baseline: number, size: number) {
  const letter = context.measureText("P").width
  context.fillText("P", x, baseline)
  for (const height of [0.52, 0.385]) context.fillRect(x - size * 0.07, baseline - size * height, letter + size * 0.12, size * 0.055)
  return x + letter + size * 0.07
}

/** Writes a line in the middle of a tag, as large as fits up to `largest`. */
function drawLine(context: CanvasRenderingContext2D, text: string, baseline: number, weight: number, largest: number, font: string) {
  let size = largest + 4
  do {
    size -= 4
    context.font = `${weight} ${size}px ${font}`
  } while (context.measureText(text).width > 660 && size > 40)
  context.fillText(text, PRINT.width / 2, baseline)
}

/** A month's rent in large type, and the town below it. */
export function printedLabel(rent: number, town: string) {
  const print = drawnTexture(PRINT.width, PRINT.height, (context) => {
    const [size, baseline, amount] = [170, 178, rent.toLocaleString("en-PH")]
    context.fillStyle = INK
    context.font = `750 ${size}px ${PRINT_FONTS.price}`
    const width = context.measureText(`P${amount}`).width + size * 0.07
    // Six figures still fit.
    const scale = Math.min(1, 660 / width)
    context.save()
    context.translate(PRINT.width / 2, baseline)
    context.scale(scale, scale)
    context.fillText(amount, drawPeso(context, -width / 2, 0, size), 0)
    context.restore()
    context.textAlign = "center"
    drawLine(context, town, 300, 600, 82, PRINT_FONTS.words)
  })
  print.colorSpace = SRGBColorSpace
  return print
}
