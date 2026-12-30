/** A place on the plan, in pixels from its top left corner, with the size its flag needs. */
export interface PlanPoint {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface FlagBox extends Box {
  id: string
}

/** Between a spot and its flag, and between two flags. */
const STEM = 12
const SPACE = 4

const covers = (a: Box, b: Box) => a.x < b.x + b.width + SPACE && b.x < a.x + a.width + SPACE && a.y < b.y + b.height + SPACE && b.y < a.y + a.height + SPACE

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), Math.max(0, max))

/** Where a flag could go, best first: above its spot, then further and further round it. */
function* positions({ x, y, width, height }: PlanPoint, area: { width: number; height: number }): Generator<Box> {
  const at = (centreX: number, top: number): Box => ({
    x: clamp(centreX - width / 2, area.width - width),
    y: clamp(top, area.height - height),
    width,
    height,
  })
  yield at(x, y - STEM - height)
  yield at(x, y + STEM)
  const reach = Math.max(area.width, area.height)
  for (let away = 0; away < reach; away += 14) {
    for (let step = 0; step < 16; step++) {
      // Starts straight up and swings from side to side, so a flag stays above its spot when it can.
      const turn = (Math.ceil(step / 2) * (step % 2 ? 1 : -1) * Math.PI) / 8
      const dx = Math.sin(turn) * (width / 2 + STEM + away)
      const dy = -Math.cos(turn) * (height / 2 + STEM + away)
      yield at(x + dx, y + dy - height / 2)
    }
  }
}

/**
 * A spot for every flag, inside the plan and clear of the others, so each price can be read and
 * pressed. Places that come first get the first pick. `blocked` is anything already drawn there.
 */
export function placeFlags(points: readonly PlanPoint[], area: { width: number; height: number }, blocked: readonly Box[] = []): FlagBox[] {
  const taken: Box[] = [...blocked]
  return points.map((point) => {
    let found: Box | undefined
    for (const box of positions(point, area)) {
      found ??= box
      if (!taken.some((other) => covers(box, other))) {
        found = box
        break
      }
    }
    // A plan too full for one more flag still shows it, above its own spot.
    const box = found!
    taken.push(box)
    return { ...box, id: point.id }
  })
}
