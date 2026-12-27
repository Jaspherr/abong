import type { Walk } from "@/lib/walk"
import type { Coordinates } from "@/types"

/** Geographic centre of the province — used when there is nothing to fit. */
export const PANGASINAN_CENTER: Coordinates = { lat: 15.98, lng: 120.36 }

/** The province with room around it. Maps can't be moved or zoomed out much further than this. */
export const PANGASINAN_BOUNDS: { southWest: Coordinates; northEast: Coordinates } = {
  southWest: { lat: 15.2, lng: 119 },
  northEast: { lat: 16.9, lng: 121.6 },
}
export const MIN_ZOOM = 9

export interface MapMarker {
  id: string
  position: Coordinates
  /** Short text rendered inside the marker, e.g. "₱4.5k". */
  label?: string
  /** Monthly rent. Markers that have one are grouped where they would cover each other. */
  price?: number
  /** Accessible / tooltip name. */
  title: string
  kind: "listing" | "place"
  verified?: boolean
  /** Radius of a circle drawn around the position instead of a pin, for a place whose exact spot isn't shown. */
  areaRadiusM?: number
}

/** A dotted path to the marker with the same id. */
export interface MapWalk extends Walk {
  id: string
}

export interface MapViewOptions {
  center: Coordinates
  zoom: number
  interactive: boolean
  /**
   * For a map inside a scrolling page: the wheel zooms only after a click or focus, and one finger
   * scrolls the page. Pinching and the zoom buttons always work.
   */
  yieldsToPage: boolean
}

/**
 * Contract every map provider implements. Components only talk to this
 * interface, so swapping OpenStreetMap for Mapbox or Google Maps means writing
 * one new adapter in ./providers and registering it in map-view.tsx.
 */
export interface MapInstance {
  setMarkers(markers: MapMarker[], activeId?: string | null): void
  setWalks(walks: MapWalk[]): void
  setActive(activeId: string | null): void
  fitToMarkers(padding?: number): void
  setView(center: Coordinates, zoom: number): void
  invalidateSize(): void
  destroy(): void
}

export interface MapAdapter {
  create(
    element: HTMLElement,
    options: MapViewOptions,
    events: { onMarkerClick?: (id: string) => void; onMarkerHover?: (id: string | null) => void; onWalksDrawn?: (count: number) => void },
  ): MapInstance
}

export type MapProviderId = "osm"
