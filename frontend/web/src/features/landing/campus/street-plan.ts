import type { TownStreets } from "@/services"
import type { Coordinates } from "@/types"

const METRES_PER_DEGREE = 111_320

/** Metres east and south of a point. Good to a few centimetres over the few kilometres of a town. */
export function metresFrom(origin: Coordinates, { lat, lng }: Coordinates) {
  return {
    x: (lng - origin.lng) * METRES_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180),
    y: (origin.lat - lat) * METRES_PER_DEGREE,
  }
}

/** Whether the box around a shape comes within reach of a spot. A river can pass by between two of its points. */
const isNear = (points: number[], x: number, y: number, reach: number) => {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
  for (let i = 0; i < points.length; i += 2) {
    left = Math.min(left, points[i])
    right = Math.max(right, points[i])
    top = Math.min(top, points[i + 1])
    bottom = Math.max(bottom, points[i + 1])
  }
  return left < x + reach && right > x - reach && top < y + reach && bottom > y - reach
}

/** A few schools stand outside the area their town's file covers. Without a road near one, its plan would be blank. */
export function reachesSchool(town: TownStreets, { x, y }: { x: number; y: number }, reach: number) {
  return town.roads.some(({ line }) => {
    for (let i = 0; i < line.length; i += 2) if (Math.hypot(line[i] - x, line[i + 1] - y) < reach) return true
    return false
  })
}

const line = (points: number[]) => {
  let path = `M${points[0]} ${points[1]}`
  for (let i = 2; i < points.length; i += 2) path += `L${points[i]} ${points[i + 1]}`
  return path
}

export interface DrawnStreets {
  buildings: string
  /** Side streets, then bigger roads. */
  roads: Array<{ size: number; path: string }>
  water: string
  streams: string
}

/** The town as a few long paths, keeping only what's within `reach` metres of a spot. */
export function drawStreets(town: TownStreets, { x, y }: { x: number; y: number }, reach: number): DrawnStreets {
  const outlines = (shapes: number[][]) =>
    shapes
      .filter((shape) => isNear(shape, x, y, reach))
      .map((shape) => `${line(shape)}Z`)
      .join("")
  const lines = (shapes: number[][]) =>
    shapes
      .filter((shape) => isNear(shape, x, y, reach))
      .map(line)
      .join("")
  const sizes = [...new Set(town.roads.map((road) => road.size))].sort((a, b) => a - b)
  return {
    buildings: outlines(town.buildings.map(({ outline }) => outline)),
    roads: sizes.map((size) => ({ size, path: lines(town.roads.filter((road) => road.size === size).map((road) => road.line)) })),
    water: outlines(town.water),
    streams: lines(town.streams),
  }
}
