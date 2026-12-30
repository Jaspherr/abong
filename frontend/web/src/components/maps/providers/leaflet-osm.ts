import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { formatPeso } from "@/lib/format"
import { walkPath } from "@/lib/walk"
import { clearOfPlaces, groupMarkers, type MarkerGroup } from "../group-markers"
import { MIN_ZOOM, PANGASINAN_BOUNDS, type MapAdapter, type MapInstance, type MapMarker, type MapWalk } from "../types"

/**
 * Standard OpenStreetMap tiles. Fine for development and demos under the OSM
 * tile usage policy; production traffic should move to a hosted tile provider
 * (Mapbox, MapTiler, Stadia…) by swapping this URL or adding a new adapter.
 */
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const FIT_PADDING = 48
/** Pixels a walk needs from end to end to be worth drawing, unless it's the one being pointed at. */
const WALK_ROOM = 20
/** Pixels between a walk's marks: enough for full-size ones with their minutes, or for small ones without. */
const TICK_ROOM = { full: 24, small: 12 }

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch)

function iconFor(marker: MapMarker) {
  if (marker.kind === "place") {
    return L.divIcon({ className: "kasya-place-marker", html: "<span></span>", iconSize: [0, 0] })
  }
  return L.divIcon({
    className: "kasya-price-marker",
    html: `<span>${escapeHtml(marker.label ?? "")}</span>`,
    iconSize: [0, 0],
  })
}

const groupIcon = (group: MarkerGroup) =>
  L.divIcon({
    className: "kasya-price-marker",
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
    const walkLayer = L.layerGroup().addTo(map)
    let walks: MapWalk[] = []
    const areas: L.LatLngBounds[] = []
    /** What's drawn now: a marker for one place, or one that stands for several. */
    let drawn: Array<{ marker: L.Marker; ids: string[]; kind: MapMarker["kind"]; verified: boolean }> = []
    let pins: MapMarker[] = []
    let activeId: string | null = null

    /** Leaflet ignores a new view while it's still zooming to the last one, so that one waits its turn. */
    const animating = map as unknown as { _animatingZoom: boolean }
    let nextView: (() => void) | undefined
    const show = (view: () => void) => {
      if (animating._animatingZoom) nextView = view
      else view()
    }
    map.on("zoomend", () => {
      const view = nextView
      nextView = undefined
      view?.()
    })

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
    /** Zoomed out, a walk shrinks to a smudge, so what's drawn depends on the room there is. */
    const drawWalks = () => {
      walkLayer.clearLayers()
      let count = 0
      for (const walk of walks) {
        const path = walkPath(walk)
        if (!path) continue
        const active = walk.id === activeId
        const start = L.latLng(walk.from.lat, walk.from.lng)
        const end = L.latLng(path.end.lat, path.end.lng)
        const way = map.project(end).subtract(map.project(start))
        if (!active && way.distanceTo([0, 0]) < WALK_ROOM) continue
        count++
        const line = L.polyline([start, end], { className: "kasya-walk", interactive: false }).addTo(walkLayer).getElement() as SVGElement
        line.dataset.active = String(active)
        const [first] = path.ticks
        if (!first) continue
        const room = map.project([first.at.lat, first.at.lng]).distanceTo(map.project(start))
        if (room < TICK_ROOM.small) continue
        for (const { minutes, at: { lat, lng } } of path.ticks) {
          // The words beside the map give the minutes too, so a mark is only for the eye.
          const tick = L.marker([lat, lng], {
            icon: L.divIcon({ className: "kasya-walk-tick", html: active && room >= TICK_ROOM.full ? `<span>${minutes} min</span>` : "", iconSize: [0, 0] }),
            interactive: false,
            keyboard: false,
            zIndexOffset: -1000,
          }).addTo(walkLayer).getElement()!
          tick.setAttribute("aria-hidden", "true")
          tick.dataset.walk = walk.id
          tick.dataset.size = room < TICK_ROOM.full ? "small" : "full"
          // Beside a steep line and under a flat one, so the minutes don't cover the way.
          tick.dataset.label = Math.abs(way.y) > Math.abs(way.x) ? "beside" : "under"
        }
      }
      events.onWalksDrawn?.(count)
    }
    map.on("zoomend", () => {
      draw()
      drawWalks()
    })

    return {
      setMarkers(markers, nextActive = null) {
        areaLayer.clearLayers()
        areas.length = 0
        activeId = nextActive
        for (const data of markers) {
          if (!data.areaRadiusM) continue
          L.circle(at(data), { radius: data.areaRadiusM, className: "kasya-area", interactive: false }).addTo(areaLayer)
          areas.push(at(data).toBounds(data.areaRadiusM * 2))
        }
        pins = markers.filter((data) => !data.areaRadiusM)
        draw()
      },
      setWalks(next) {
        walks = next
        drawWalks()
      },
      setActive(next) {
        activeId = next
        applyActive()
        drawWalks()
      },
      fitToMarkers(padding = FIT_PADDING) {
        const points = pins.map(at)
        if (points.length === 1 && areas.length === 0) return show(() => map.setView(points[0], 15))
        const bounds = L.latLngBounds(points)
        areas.forEach((area) => bounds.extend(area))
        if (bounds.isValid()) show(() => map.fitBounds(bounds, { padding: [padding, padding], maxZoom: 15 }))
      },
      setView(center, zoom) {
        show(() => map.setView([center.lat, center.lng], zoom))
      },
      invalidateSize() {
        map.invalidateSize()
      },
      destroy() {
        // Leaflet ends a zoom on a timer that remove() doesn't cancel, and it fails once the map is gone.
        animating._animatingZoom = false
        map.remove()
      },
    }
  },
}
