import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { formatPeso } from "@/lib/format"
import { clearOfPlaces, groupMarkers, type MarkerGroup } from "../group-markers"
import { MIN_ZOOM, PANGASINAN_BOUNDS, type MapAdapter, type MapInstance, type MapMarker } from "../types"

/**
 * Standard OpenStreetMap tiles. Fine for development and demos under the OSM
 * tile usage policy; production traffic should move to a hosted tile provider
 * (Mapbox, MapTiler, Stadia…) by swapping this URL or adding a new adapter.
 */
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const FIT_PADDING = 48

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch)

function iconFor(marker: MapMarker) {
  if (marker.kind === "place") {
    return L.divIcon({ className: "abong-place-marker", html: "<span></span>", iconSize: [0, 0] })
  }
  return L.divIcon({
    className: "abong-price-marker",
    html: `<span>${escapeHtml(marker.label ?? "")}</span>`,
    iconSize: [0, 0],
  })
}

const groupIcon = (group: MarkerGroup) =>
  L.divIcon({
    className: "abong-price-marker",
    html: `<span>${group.ids.length} from ${formatPeso(group.lowestPrice)}</span>`,
    iconSize: [0, 0],
  })

/** Lets the page scroll past the map until someone chooses to use it. */
function yieldToPage(map: L.Map, element: HTMLElement) {
  const wheelOn = () => map.scrollWheelZoom.enable()
  const wheelOff = () => map.scrollWheelZoom.disable()
  wheelOff()
  element.addEventListener("click", wheelOn)
  element.addEventListener("focusin", wheelOn)
  element.addEventListener("mouseleave", wheelOff)
  element.addEventListener("focusout", (e) => {
    if (!element.contains(e.relatedTarget as Node | null)) wheelOff()
  })
  // Leaflet blocks one-finger scrolling wherever dragging is on, so only a mouse turns it on.
  map.dragging.disable()
  element.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") map.dragging.enable()
  })
  element.addEventListener("pointerleave", (e) => {
    if (e.buttons === 0) map.dragging.disable()
  })
}

export const leafletOsmAdapter: MapAdapter = {
  create(element, options, events): MapInstance {
    const map = L.map(element, {
      center: [options.center.lat, options.center.lng],
      zoom: options.zoom,
      minZoom: MIN_ZOOM,
      maxBounds: L.latLngBounds(
        [PANGASINAN_BOUNDS.southWest.lat, PANGASINAN_BOUNDS.southWest.lng],
        [PANGASINAN_BOUNDS.northEast.lat, PANGASINAN_BOUNDS.northEast.lng],
      ),
      zoomControl: options.interactive,
      scrollWheelZoom: options.interactive,
      dragging: options.interactive,
      touchZoom: options.interactive,
      doubleClickZoom: options.interactive,
      keyboard: options.interactive,
      attributionControl: true,
    })
    map.attributionControl.setPrefix(false)
    if (options.interactive && options.yieldsToPage) yieldToPage(map, element)
    L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map)

    const layer = L.layerGroup().addTo(map)
    const areaLayer = L.layerGroup().addTo(map)
    const areas: L.LatLngBounds[] = []
    /** What's drawn now: a marker for one place, or one that stands for several. */
    let drawn: Array<{ marker: L.Marker; ids: string[]; kind: MapMarker["kind"]; verified: boolean }> = []
    let pins: MapMarker[] = []
    let activeId: string | null = null

    const at = (marker: MapMarker) => L.latLng(marker.position.lat, marker.position.lng)

    const applyActive = () => {
      for (const { marker, ids, kind, verified } of drawn) {
        const el = marker.getElement()
        if (!el) continue
        const active = activeId !== null && ids.includes(activeId)
        el.dataset.active = String(active)
        el.dataset.verified = String(verified)
        marker.setZIndexOffset(active ? 1000 : kind === "place" ? 500 : 0)
      }
    }

    const drawPin = (data: MapMarker, position = at(data)) => {
      const marker = L.marker(position, {
        icon: iconFor(data),
        title: data.title,
        alt: data.title,
        keyboard: options.interactive && data.kind === "listing",
        riseOnHover: true,
      })
      if (data.kind === "listing") {
        marker.on("click", () => events.onMarkerClick?.(data.id))
        marker.on("mouseover", () => events.onMarkerHover?.(data.id))
        marker.on("mouseout", () => events.onMarkerHover?.(null))
      }
      marker.addTo(layer)
      if (data.kind === "listing") {
        // Leaflet has no focus events of its own.
        const el = marker.getElement()
        el?.addEventListener("focus", () => events.onMarkerHover?.(data.id))
        el?.addEventListener("blur", () => events.onMarkerHover?.(null))
      }
      drawn.push({ marker, ids: [data.id], kind: data.kind, verified: Boolean(data.verified) })
    }

    const drawGroup = (group: MarkerGroup, members: MapMarker[]) => {
      const title = `${group.ids.length} places from ${formatPeso(group.lowestPrice)}. Zoom in to see each one.`
      const marker = L.marker(map.unproject([group.x, group.y]), { icon: groupIcon(group), title, alt: title, keyboard: options.interactive, riseOnHover: true })
      marker.on("click", () => {
        // The marker is about to be replaced, so keyboard focus moves to the map instead of being lost.
        if (marker.getElement() === document.activeElement) map.getContainer().focus({ preventScroll: true })
        const bounds = L.latLngBounds(members.map(at))
        const fits = map.getBoundsZoom(bounds, false, L.point(FIT_PADDING, FIT_PADDING))
        map.setView(bounds.getCenter(), Math.min(Math.max(fits, map.getZoom() + 1), map.getMaxZoom()))
      })
      marker.addTo(layer)
      drawn.push({ marker, ids: group.ids, kind: "listing", verified: false })
    }

    /** Which markers touch depends on the zoom, so this runs again after every zoom. */
    const draw = () => {
      layer.clearLayers()
      drawn = []
      const byId = new Map(pins.map((pin) => [pin.id, pin]))
      const placed = pins.flatMap((pin) => {
        if (pin.price === undefined) return []
        const { x, y } = map.project(at(pin))
        return [{ id: pin.id, x, y, price: pin.price }]
      })
      const places = pins.filter((pin) => pin.price === undefined)
      for (const place of places) drawPin(place)
      for (const group of clearOfPlaces(groupMarkers(placed), places.map((place) => map.project(at(place))))) {
        const members = group.ids.flatMap((id) => byId.get(id) ?? [])
        if (members.length === 1) drawPin(members[0], map.unproject([group.x, group.y]))
        else drawGroup(group, members)
      }
      applyActive()
    }
    map.on("zoomend", draw)

    return {
      setMarkers(markers, nextActive = null) {
        areaLayer.clearLayers()
        areas.length = 0
        activeId = nextActive
        for (const data of markers) {
          if (!data.areaRadiusM) continue
          L.circle(at(data), { radius: data.areaRadiusM, className: "abong-area", interactive: false }).addTo(areaLayer)
          areas.push(at(data).toBounds(data.areaRadiusM * 2))
        }
        pins = markers.filter((data) => !data.areaRadiusM)
        draw()
      },
      setActive(next) {
        activeId = next
        applyActive()
      },
      fitToMarkers(padding = FIT_PADDING) {
        const points = pins.map(at)
        if (points.length === 1 && areas.length === 0) {
          map.setView(points[0], 15)
          return
        }
        const bounds = L.latLngBounds(points)
        areas.forEach((area) => bounds.extend(area))
        if (bounds.isValid()) map.fitBounds(bounds, { padding: [padding, padding], maxZoom: 15 })
      },
      setView(center, zoom) {
        map.setView([center.lat, center.lng], zoom)
      },
      invalidateSize() {
        map.invalidateSize()
      },
      destroy() {
        // Leaflet ends a zoom on a timer that remove() doesn't cancel, and it fails once the map is gone.
        ;(map as unknown as { _animatingZoom: boolean })._animatingZoom = false
        map.remove()
      },
    }
  },
}
