/** Space a marker takes on screen, in pixels, with a little room around it. */
const SINGLE_WIDTH = 68
const GROUP_WIDTH = 124
const HEIGHT = 30

/** From a school's or workplace's centre to the nearest edge of a label, in pixels. */
const PLACE_RADIUS = 8
const PLACE_GAP = PLACE_RADIUS + 2

export interface PlacedMarker {
  id: string
  /** Position on screen, in pixels. */
  x: number
  y: number
  price: number
}

export interface MarkerGroup {
  ids: string[]
  x: number
  y: number
  lowestPrice: number
}

const widthOf = (group: MarkerGroup) => (group.ids.length > 1 ? GROUP_WIDTH : SINGLE_WIDTH)

const overlaps = (a: MarkerGroup, b: MarkerGroup) => Math.abs(a.x - b.x) < (widthOf(a) + widthOf(b)) / 2 && Math.abs(a.y - b.y) < HEIGHT

function merge(a: MarkerGroup, b: MarkerGroup): MarkerGroup {
  const total = a.ids.length + b.ids.length
  return {
    ids: [...a.ids, ...b.ids],
    x: (a.x * a.ids.length + b.x * b.ids.length) / total,
    y: (a.y * a.ids.length + b.y * b.ids.length) / total,
    lowestPrice: Math.min(a.lowestPrice, b.lowestPrice),
  }
}

/** Joins markers that would cover each other. A wider group can reach its neighbours, so it repeats until none touch. */
export function groupMarkers(markers: PlacedMarker[]): MarkerGroup[] {
  const groups: MarkerGroup[] = markers.map(({ id, x, y, price }) => ({ ids: [id], x, y, lowestPrice: price }))
  for (let i = 0; i < groups.length; i++) {
    const j = groups.findIndex((other, k) => k > i && overlaps(groups[i], other))
    if (j < 0) continue
    groups[i] = merge(groups[i], groups[j])
    groups.splice(j, 1)
    i = -1
  }
  return groups
}

/** A label sits above its point, so it covers a place just above that point. */
const covers = (group: MarkerGroup, place: { x: number; y: number }) =>
  Math.abs(group.x - place.x) < widthOf(group) / 2 + PLACE_RADIUS && place.y + PLACE_RADIUS > group.y - HEIGHT && place.y - PLACE_RADIUS < group.y

/** Moves a label up or down off a school or workplace it covers, unless that would cover something else. */
export function clearOfPlaces(groups: MarkerGroup[], places: Array<{ x: number; y: number }>): MarkerGroup[] {
  const moved = [...groups]
  for (const [i, group] of groups.entries()) {
    const place = places.find((p) => covers(group, p))
    if (!place) continue
    const free = [place.y - PLACE_GAP, place.y + PLACE_GAP + HEIGHT]
      .sort((a, b) => Math.abs(a - group.y) - Math.abs(b - group.y))
      .map((y) => ({ ...group, y }))
      .find((option) => !places.some((p) => covers(option, p)) && !moved.some((other, j) => j !== i && overlaps(option, other)))
    if (free) moved[i] = free
  }
  return moved
}
