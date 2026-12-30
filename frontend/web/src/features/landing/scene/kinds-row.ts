import { Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PlaneGeometry, ShadowMaterial, Vector3 } from "three"
import type { SceneBoard, Spots } from "../scene-board"
import { YELLOW } from "./materials"
import { abs, clamp, cos, inSteps, max, min, PI, sin } from "./maths"
import { inWindow, pictureOf } from "./picture"
import { createBuilding, createKit, KINDS, type SmallBuilding } from "./small-buildings"
import type { Light, Stage } from "./stage"

/* The nine kinds of home, each on a plot of the same size, standing on the labels of the row of buttons. */

const PLOT = { width: 1.24, depth: 1.06, height: 0.05 }
/** Every building is seen from the same side. */
const PITCH = 0.36
const YAW = -0.56
/** How far the front corner of a plot lies below its middle. */
const DROP = ((PLOT.width * sin(-YAW) + PLOT.depth * cos(YAW)) / 2) * sin(PITCH)
const LIGHT: Light = { sun: { x: -0.62, y: 1.1, z: 0.9 }, power: 2.35, sky: 0.9, ground: "#ece7dc", colour: 0xfffaf0 }
/** The first goes up this long after the row is reached, and each of the others this much later. */
const STARTS = { first: 0.06, next: 0.055 }

const easeOut = (share: number) => 1 - (1 - share) ** 3

/** A value on its way to another, that arrives with a little spring. */
const spring = (stiffness: number, damping: number, at = 0) => ({ at, speed: 0, to: at, stiffness, damping })
type Spring = ReturnType<typeof spring>
function move(value: Spring, seconds: number, still: boolean) {
  if (still) {
    value.at = value.to
    return 0
  }
  inSteps(seconds, (each) => {
    value.speed += ((value.to - value.at) * value.stiffness - value.speed * value.damping) * each
    value.at += value.speed * each
  })
  return abs(value.speed) + abs(value.to - value.at)
}

interface Plot extends SmallBuilding {
  place: Group
  turn: Group
  /** The plot, the building and the yard, which rise together. */
  raised: Group
  slab: Mesh
  soil: MeshStandardMaterial
  /** Put up, chosen, pointed at, and the yard filled in. */
  built: Spring
  open: Spring
  near: Spring
  yardUp: Spring
}

export async function createKindsRow(stage: Stage, board: SceneBoard, step: <T>(build: () => T) => Promise<T>) {
  const row = new Group()
  row.name = "kinds of home"
  const camera = new OrthographicCamera(0, 1, 0, -1, -2000, 2000)
  const stone = new Color("#d8d2c4")
  const yellow = new Color(YELLOW)
  const ground = new ShadowMaterial({ transparent: true, opacity: 0.2, color: 0x2a2314 })
  // With these soft shadows, whatever takes a shadow throws one too. The ground is told not to.
  const nothing = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  const floor = new PlaneGeometry(2.6, 2.6)
  const kit = await step(() => createKit(stage))

  const plots: Plot[] = []
  for (const kind of KINDS)
    await step(() => {
      const building = createBuilding(kit, kind)
      const [place, turn, raised] = [new Group(), new Group(), new Group()]
      place.name = kind
      turn.rotation.set(PITCH, YAW, 0)
      const shade = new Mesh(floor, ground)
      shade.rotation.x = -PI / 2
      shade.position.y = -PLOT.height
      shade.receiveShadow = true
      shade.customDepthMaterial = nothing
      const soil = stage.inWhiteRoom(new MeshStandardMaterial({ color: stone.clone(), roughness: 0.9 }), 1)
      const slab = new Mesh(kit.shapes.box, soil)
      slab.name = "plot"
      slab.position.y = -PLOT.height / 2
      slab.castShadow = slab.receiveShadow = true
      building.building.position.z = kind === "all" ? 0 : -0.1
      raised.add(slab, building.building, building.yard)
      turn.add(shade, raised)
      place.add(turn)
      row.add(place)
      plots.push({
        ...building,
        place,
        turn,
        raised,
        slab,
        soil,
        built: spring(150, 21),
        open: spring(120, 15),
        near: spring(170, 18),
        yardUp: spring(170, 19),
      })
    })
  stage.add(row)
  await stage.prepare(row)

  /** The kind the pointer or the keyboard is at. */
  let near: string | null = null
  let listening: HTMLElement | null = null
  const listen = ({ row: buttons }: Spots["kinds"]) => {
    if (listening === buttons) return
    listening = buttons
    const { signal } = stage
    const at = (event: Event) => (event.target as Element).closest<HTMLElement>("button")
    const look = (kind: string | null) => {
      near = kind
      stage.kick()
    }
    buttons.addEventListener("pointerover", (event) => look(event.pointerType === "mouse" ? (at(event)?.dataset.kind ?? null) : null), { signal })
    buttons.addEventListener("pointerleave", () => look(null), { signal })
    buttons.addEventListener("focusin", (event) => look(at(event)?.matches(":focus-visible") ? at(event)!.dataset.kind! : null), { signal })
    buttons.addEventListener("focusout", () => look(null), { signal })
    sizes.observe(buttons)
  }

  /** Something other than the springs has changed how it looks. */
  let stale = true
  const redraw = () => {
    stale = true
    stage.kick()
  }
  const sizes = new ResizeObserver(redraw)
  stage.signal.addEventListener("abort", () => sizes.disconnect())

  /** Seconds since the row was reached. It goes up once, and only in front of someone who gets there afterwards. */
  let reached = -1
  const isReached = ({ row: buttons }: Spots["kinds"]) => buttons.getBoundingClientRect().top < window.innerHeight * 0.88
  const opening = board.get("kinds")
  if (stage.still || (opening && isReached(opening))) reached = Infinity

  const arrange = ({ row: buttons, canvas }: Spots["kinds"]) => {
    let largest = 0
    buttons.querySelectorAll<HTMLElement>(":scope > button").forEach((button, order) => {
      const plot = plots[KINDS.findIndex((kind) => kind === button.dataset.kind)]
      const label = button.querySelector<HTMLElement>(".l-kind-label")
      if (!plot || !label) return
      const unit = min(button.offsetWidth * 0.82, 178) / 1.62
      largest = max(largest, unit)
      // Each one stands a little nearer than the one before it, or its shadow would fall on the next one's ground.
      plot.place.position.set(
        button.offsetLeft + button.offsetWidth / 2 - canvas.offsetLeft,
        canvas.offsetTop - (label.offsetTop - 9 - (DROP + PLOT.height) * unit),
        (order - 4) * unit * 1.35,
      )
      plot.place.scale.setScalar(unit)
    })
    return largest
  }

  const pose = (plot: Plot) => {
    const built = clamp(plot.built.at, 0, 1.06)
    // The plot comes up, the walls grow out of it, and the roof is set down last.
    const [ground, walls, roof] = [easeOut(clamp(built / 0.4)), easeOut(clamp((built - 0.22) / 0.5)), easeOut(clamp((built - 0.5) / 0.5))]
    const [open, pointed, yard] = [plot.open.at, clamp(plot.near.at, 0, 1.1), clamp(plot.yardUp.at, 0, 1.08)]
    plot.place.visible = built > 0.004
    plot.raised.position.y = -0.34 * (1 - ground) + 0.075 * pointed
    plot.slab.scale.set(PLOT.width * (0.55 + 0.45 * ground), PLOT.height, PLOT.depth * (0.55 + 0.45 * ground))
    plot.building.visible = walls > 0.01
    plot.building.scale.set(plot.size, plot.size * max(0.01, walls), plot.size)
    for (const { part, y } of plot.roofs) {
      part.position.y = y + 0.085 * open + (1 - roof) * 0.55
      part.visible = roof > 0.02
    }
    for (const door of plot.doors) door.rotation.y = -1.25 * open - 0.35 * pointed
    plot.glass.emissiveIntensity = max(0, open, pointed * 0.55) * 1.5
    plot.turn.rotation.y = YAW + pointed * 0.26
    plot.yard.visible = yard > 0.02 && walls > 0.9
    plot.yard.scale.y = max(0.01, yard)
    plot.yard.position.y = -0.02 * (1 - yard)
    plot.soil.color.copy(stone).lerp(yellow, clamp(open))
  }

  const draw = (spot: Spots["kinds"]) => {
    const { box, paint } = pictureOf(spot.canvas)
    const [width, height] = [box.right - box.left, box.bottom - box.top]
    if (!inWindow(box)) return false
    const unit = arrange(spot)
    plots.forEach(pose)
    camera.right = width
    camera.bottom = -height
    camera.updateProjectionMatrix()
    const reach = max(width, height) / 2 + 40 + unit * 4.5
    return stage.draw({ box, groups: [row], camera, centre: new Vector3(width / 2, -height / 2, 0), reach, light: LIGHT, softness: 4, paint })
  }

  return {
    redraw,
    /** One frame. True while anything in the row moves. */
    step: (seconds: number) => {
      const spot = board.get("kinds")
      if (!spot) return false
      listen(spot)
      if (reached < 0 && isReached(spot)) reached = 0
      else if (reached >= 0) reached += seconds
      let movement = 0
      plots.forEach((plot, index) => {
        const chosen = KINDS[index] === spot.chosen
        plot.built.to = reached >= STARTS.first + index * STARTS.next ? 1 : 0
        plot.open.to = chosen ? 1 : 0
        plot.near.to = KINDS[index] === near && !stage.still ? 1 : 0
        plot.yardUp.to = chosen || KINDS[index] === near ? 1 : 0
        const before = [plot.built, plot.open, plot.near, plot.yardUp].map(({ at }) => at)
        for (const value of [plot.built, plot.open, plot.near, plot.yardUp]) movement += move(value, seconds, stage.still)
        if (stage.still && [plot.built, plot.open, plot.near, plot.yardUp].some(({ at }, i) => at !== before[i])) stale = true
      })
      const rising = reached >= 0 && reached < STARTS.first + KINDS.length * STARTS.next
      const busy = movement > 0.006 || rising
      if (busy) stale = true
      if (stale && draw(spot)) stale = false
      return busy
    },
  }
}
