import { createContext, useContext, useLayoutEffect } from "react"
import type { BedState } from "@/lib/availability"
import type { TownStreets } from "@/services"

/** One room of the best fit, as the cut-open house shows it. */
export interface HouseRoom {
  id: string
  /** Let bed by bed. Otherwise the room is one bed for everyone in it. */
  perBed: boolean
  sleeps: number
  beds: BedState[]
}

/** An open place on the model of the streets, in metres east and south of its middle. */
export interface StreetPlace {
  id: string
  x: number
  y: number
  best: boolean
  /** False when only the neighbourhood is known. */
  exact: boolean
}

export interface SavedKey {
  id: string
  rent: number
  town: string
}

/** Every part of the page the 3D scene draws on: where it goes, and what it shows. */
export interface Spots {
  /** The canvas that moves with the renter's key. */
  travel: { canvas: HTMLCanvasElement }
  kinds: { row: HTMLElement; canvas: HTMLCanvasElement; chosen: string }
  places: { section: HTMLElement; lock: HTMLElement; best: string | null }
  house: { section: HTMLElement; canvas: HTMLCanvasElement; list: HTMLElement; listing: string; rooms: HouseRoom[] }
  streets: {
    view: HTMLElement
    canvas: HTMLCanvasElement
    /** Holds the price flags and the school's name, which the scene moves. */
    labels: HTMLElement
    town: TownStreets
    /** Where the school stands, in the town file's metres. */
    middle: { x: number; y: number }
    school: string
    places: StreetPlace[]
    fiveMinutes: number
    roughly: number
  }
  cash: { chart: HTMLElement; line: HTMLElement; amount: HTMLElement }
  landlords: {
    section: HTMLElement
    air: HTMLElement
    canvas: HTMLCanvasElement
    /** The room left for the ring, and what stands on either side of it. */
    middle: HTMLElement
    rentControl: HTMLElement
    bedsControl: HTMLElement
    card: HTMLElement
    rent: number
    beds: number
    onBeds: (beds: number) => void
  }
  saved: { canvas: HTMLCanvasElement; keys: SavedKey[] }
}
export type SpotName = keyof Spots

const same = (a: object | null, b: object | null) => {
  if (!a || !b) return a === b
  return Object.entries(a).every(([key, value]) => value === (b as Record<string, unknown>)[key])
}

/** Where the sections and the scene meet, so neither has to know the other. */
export class SceneBoard {
  private readonly spots: Partial<Spots> = {}
  private readonly listeners = new Set<(name: SpotName) => void>()

  get<Name extends SpotName>(name: Name): Spots[Name] | null {
    return this.spots[name] ?? null
  }

  put<Name extends SpotName>(name: Name, spot: Spots[Name] | null) {
    if (same(this.get(name), spot)) return
    if (spot) this.spots[name] = spot
    else delete this.spots[name]
    for (const listener of this.listeners) listener(name)
  }

  watch(listener: (name: SpotName) => void, signal: AbortSignal) {
    this.listeners.add(listener)
    signal.addEventListener("abort", () => this.listeners.delete(listener), { once: true })
  }
}

/** "on" once every part is there, and "off" where 3D can't be drawn: every section then shows its flat version. */
export type SceneStatus = "starting" | "on" | "off"

export interface SceneLink {
  board: SceneBoard
  status: SceneStatus
  setStatus: (status: SceneStatus) => void
}

export const SceneContext = createContext<SceneLink | null>(null)

export function useLandingScene() {
  const scene = useContext(SceneContext)
  if (!scene) throw new Error("useLandingScene must be used inside the landing layout")
  return scene
}

/** Whether sections leave room for their models. They do from the start, so nothing moves when the models arrive. */
export const useHas3D = () => useLandingScene().status !== "off"

/** Puts a section's part on the board, and takes it off when the section goes. */
export function useSpot<Name extends SpotName>(name: Name, read: () => Spots[Name] | null) {
  const { board } = useLandingScene()
  // After every change. The board only passes on what's really new.
  useLayoutEffect(() => board.put(name, read()))
  useLayoutEffect(() => () => board.put(name, null), [board, name])
}
