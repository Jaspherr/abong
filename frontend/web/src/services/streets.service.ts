import type { Coordinates } from "@/types"

/** A line or outline as x, y, x, y… in metres east and south of the town's centre. */
type Points = number[]

/** The shape of the files in public/streets: OpenStreetMap data, so its credit is shown wherever they're drawn. */
interface StreetFile {
  /** Latitude and longitude of the centre. */
  c: [number, number]
  /** Buildings: the height, then the outline. */
  b: number[][]
  /** Roads: how major the road is, 3 for the biggest, then the line. */
  r: number[][]
  /** Ponds and rivers wide enough to have an outline. */
  w?: Points[]
  /** Streams. */
  wl?: Points[]
}

export interface TownStreets {
  centre: Coordinates
  /** Heights are in metres. */
  buildings: Array<{ height: number; outline: Points }>
  roads: Array<{ size: number; line: Points }>
  water: Points[]
  streams: Points[]
}

/** The towns that have a street file. Anywhere else, the flat map stands in. */
const TOWNS = new Set(["alaminos", "bayambang", "binmaley", "calasiao", "dagupan", "lingayen", "mangaldan", "san-carlos", "urdaneta", "villasis"])

export const streetsService = {
  hasTown: (townId: string) => TOWNS.has(townId),

  /** One town's streets and buildings. Only asked for when they're about to be drawn. */
  async load(townId: string): Promise<TownStreets> {
    const response = await fetch(`/streets/${townId}.json`)
    if (!response.ok) throw new Error(`No street file for ${townId}`)
    const file = (await response.json()) as StreetFile
    return {
      centre: { lat: file.c[0], lng: file.c[1] },
      buildings: file.b.map(([height, ...outline]) => ({ height, outline })),
      roads: file.r.map(([size, ...line]) => ({ size, line })),
      water: file.w ?? [],
      streams: file.wl ?? [],
    }
  },
}
