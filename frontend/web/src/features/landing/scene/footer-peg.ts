import { Group, Mesh, type Object3D } from "three"
import type { SceneBoard, SavedKey } from "../scene-board"
import { createPeg, createTag, inMetal, printedLabel, sized } from "./hardware"
import { KeySet } from "./keyring"
import type { Materials } from "./materials"
import { clamp, max, min } from "./maths"
import { inWindow, pictureOf } from "./picture"
import type { Stage } from "./stage"

/* The page ends where it began: the renter's keys on a peg, and beside them a small key for each saved place. */

/** Where a ring hangs, from the peg it hangs on. */
const HANGS = [0, -0.31, 0.21] as const
const SMALL = 0.62

interface Models {
  renter: () => Object3D
  plain: () => Object3D
  doorway: () => Object3D
}

export function createFooterPeg(stage: Stage, board: SceneBoard, materials: Materials, { renter, plain, doorway }: Models) {
  const root = new Group()
  root.name = "last peg"
  const peg = createPeg(materials)
  const white = materials.card.clone()
  white.color.set("#ffffff")
  const own = new KeySet(
    materials,
    [
      { name: "steel", object: renter(), at: 0.06, rest: [0, -0.16, 0.05], depth: 0, mass: 1 },
      { name: "tag", object: sized(doorway(), 0.76), at: -0.85, rest: [0, 0.22, -0.24], depth: 0.13, mass: 1.25 },
      { name: "brass", object: plain(), at: 0.4, rest: [0, 0.16, 0.44], depth: -0.1, mass: 1 },
    ],
    { stiffness: 34, damping: 2.2 },
  )
  own.root.position.set(...HANGS)
  root.add(own.root, peg.clone())
  stage.add(root)

  let saved: { id: string; group: Group; set: KeySet<"key" | "tag">; print: ReturnType<typeof printedLabel> }[] = []
  let greeted = false
  let stale = true

  const hang = ({ id, rent, town }: SavedKey, order: number) => {
    const print = printedLabel(rent, town)
    const [metal, card] = order % 2 ? [materials.steel, materials.card] : [materials.brass, white]
    const set = new KeySet<"key" | "tag">(
      materials,
      [
        { name: "key", object: sized(inMetal(plain(), metal), 0.98), at: 0.3, rest: [0, 0.1, 0.24], depth: -0.05, mass: 1 },
        { name: "tag", object: sized(createTag(card, print), 0.86), at: -0.12, rest: [0, -0.06, -0.05], depth: 0.13, mass: 1.1 },
      ],
      { stiffness: 40, damping: 2.2 },
    )
    set.root.position.set(...HANGS)
    const group = new Group()
    group.name = "saved place"
    group.add(set.root, peg.clone())
    group.scale.setScalar(SMALL)
    root.add(group)
    if (greeted && !stage.still) set.knock(order % 2 ? -1.2 : 1.2, 1, 1)
    return { id, group, set, print }
  }

  const everySet = () => [own, ...saved.map(({ set }) => set)]

  return {
    redraw: () => {
      stale = true
    },
    /** One key for each saved place: five at most, two on phones. */
    update: () => {
      const keys = (board.get("saved")?.keys ?? []).slice(stage.size.width > 860 ? -5 : -2)
      for (const { group, set, print } of saved.filter(({ id }) => !keys.some((key) => key.id === id))) {
        root.remove(group)
        print.dispose()
        set.ring.traverse((part) => part instanceof Mesh && part.geometry.dispose())
      }
      saved = keys.map((key, order) => saved.find(({ id }) => id === key.id) ?? hang(key, order))
      saved.forEach(({ group }, order) => group.position.set(-(2.05 + order * 1.32), -0.1, 0))
      stale = true
      stage.kick()
    },
    /** One frame. True while anything on the wall still swings. */
    step: (seconds: number, changed: boolean) => {
      const spot = board.get("saved")
      if (!spot) return false
      const { box, paint } = pictureOf(spot.canvas)
      const wall = document.getElementById("own")?.getBoundingClientRect()
      // The dark wall above lifts off the footer. Until it does, there is nothing to see.
      if (!inWindow(box, 60) || (wall && wall.bottom >= window.innerHeight + 8)) return false
      if (stage.still && !stale && !changed) return false
      if (stage.still) for (const set of everySet()) set.settle()
      else {
        const pull = stage.scrollSpeed()
        for (const set of everySet()) {
          if (!greeted) set.knock(1.5, 1.4, 1.3)
          set.hang(seconds, clamp(pull * -0.05, -3, 3), clamp(pull * 0.09, -5, 5))
        }
      }
      greeted = true
      const [width, height] = [box.right - box.left, box.bottom - box.top]
      const unit = height / 3.86
      // The canvas reaches to the edge of the page, and the keys hang by the word.
      const word = spot.canvas.parentElement!.getBoundingClientRect()
      root.position.copy(stage.at(word.right + stage.size.width * 0.03 - unit * 1.75, box.top + unit * 0.3))
      root.scale.setScalar(unit)
      const across = min(width, height * 1.6)
      const drawn = stage.draw({
        box,
        groups: [root],
        centre: stage.at(box.right - across / 2, box.top + height / 2),
        reach: max(height, across) * (saved.length > 2 ? 0.9 : 0.6),
        wallZ: 0,
        shade: 0.42,
        softness: 7,
        paint,
      })
      if (drawn) stale = false
      return !(stage.still || stage.asleep())
    },
  }
}
