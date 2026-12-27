import type { PropertyType } from "@/types"

/** x, y, width and height in a drawing's 520 by 350 units. */
export type Pane = readonly [x: number, y: number, width: number, height: number]

const range = (count: number, start: number, step: number) => Array.from({ length: count }, (_, index) => start + index * step)

/**
 * The parts of each drawing that can light up: one for each open slot. They match the shapes in
 * `type-drawings.tsx`. A bedspace has a single window, so its two beds light instead.
 */
export const TYPE_WINDOWS: Record<PropertyType, Pane[]> = {
  "boarding-house": range(4, 156, 72).flatMap((x): Pane[] => [
    [x, 158, 28, 26],
    [x, 243, 28, 26],
  ]),
  bedspace: [
    [130, 103, 200, 22],
    [130, 225, 200, 22],
  ],
  room: [[172, 92, 86, 66]],
  dormitory: [131, 176, 221, 266].flatMap((y) => [...range(5, 72, 29), ...range(5, 307, 29)].map((x): Pane => [x, y, 22, 26])),
  studio: [[335, 120, 90, 82]],
  apartment: range(3, 66, 129).flatMap((x): Pane[] => [
    [x + 24, 128, 81, 50],
    [x + 70, 234, 44, 38],
  ]),
  condominium: range(13, 28, 16).flatMap((y) => range(4, 190, 35).map((x): Pane => [x, y, 35, 16])),
  house: [
    [144, 121, 59, 52],
    [248, 121, 59, 52],
    [144, 218, 59, 48],
    [373, 174, 39, 39],
    [373, 229, 39, 39],
  ],
}
