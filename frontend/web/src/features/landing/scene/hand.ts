import type { Carry, Spot } from "./carry"
import { abs } from "./maths"
import type { Stage } from "./stage"

/* Mouse, trackpad and touch. */

/** How far outside its outline a piece can still be caught, in pixels. */
const MOUSE_SLACK = 5
const TOUCH_SLACK = 15
/** Rest a finger on the keys this long, or pull it this far sideways, and they're yours. */
const HOLD_FOR = 130
const PULL_BY = 7

const CONTROLS = "a, button, input, select, textarea, label, [role=option], [role=listbox]"

interface HandOptions {
  carry: Carry
  /** Receives the pointer while the keys are held. */
  keysCanvas: HTMLCanvasElement
  /** The hero and the header. What lies on top of them, like an open list, isn't part of them. */
  surfaces: HTMLElement[]
  canHold: () => boolean
  /** The mouse moved, and whether it was over the keys. */
  onMove: (event: PointerEvent, overKeys: boolean) => void
}

/** Listens for a hand on the keys. Stops with the stage. */
export function createHand(stage: Stage, { carry, keysCanvas, surfaces, canHold, onMove }: HandOptions) {
  const { signal } = stage
  const root = document.documentElement
  /** Shown as a class on the document, so the pointer looks right over everything on the page. */
  const show = (look: "can-grab" | "holding" | "waiting", on: boolean) => root.classList.toggle(`l-${look}`, on)

  let overKeys = false
  let mouse: { target: EventTarget | null; clientX: number; clientY: number } | null = null
  /** A finger on the keys that might still scroll the page: where it came down, and where it is. */
  let waiting: { spot: Spot; pointer: number; x: number; y: number; toX: number; toY: number; timer: number } | null = null
  /** Until this moment a click is the end of carrying, not a press of what's underneath. */
  let ignoreClicksUntil = 0

  const setOverKeys = (on: boolean) => {
    if (overKeys === on) return
    overKeys = on
    show("can-grab", on)
  }
  const isControl = (target: EventTarget | null) => target instanceof Element && target.closest(CONTROLS) !== null
  /** Controls come first, unless the keys are in front of them. An open list or menu always does. */
  const isInReach = (target: EventTarget | null) =>
    target instanceof Node && surfaces.some((surface) => surface.contains(target)) && (carry.inFront() || !isControl(target))
  const find = (x: number, y: number, slack: number) => (canHold() && !carry.held() ? carry.find(x, y, slack) : null)

  const pickUp = (spot: Spot, pointer: number, x: number, y: number) => {
    ignoreClicksUntil = Infinity
    setOverKeys(false)
    window.getSelection()?.removeAllRanges()
    carry.pickUp(spot, pointer, x, y)
    show("holding", true)
    try {
      keysCanvas.setPointerCapture(pointer)
    } catch {
      // The pointer has already gone. The keys are let go when it says so.
    }
  }
  const stopWaiting = () => {
    if (!waiting) return
    window.clearTimeout(waiting.timer)
    waiting = null
    show("waiting", false)
  }
  const pickUpWaiting = () => {
    if (!waiting) return
    const { spot, pointer, x, y, toX, toY } = waiting
    stopWaiting()
    const now = find(toX, toY, TOUCH_SLACK + 8)
    if (now) {
      pickUp(now, pointer, toX, toY)
      return
    }
    // The finger has already left the keys: they come after it.
    pickUp(spot, pointer, x, y)
    const held = carry.held()
    if (held) [held.toX, held.toY] = [toX, toY]
  }
  const letGo = () => {
    stopWaiting()
    const held = carry.held()
    if (!held) return
    carry.letGo()
    show("holding", false)
    if (keysCanvas.hasPointerCapture(held.pointer)) keysCanvas.releasePointerCapture(held.pointer)
  }
  const onPointerGone = (event: PointerEvent) => {
    // The browser sends the click just after the button comes up, even if the keys were let go before that.
    if (ignoreClicksUntil === Infinity) ignoreClicksUntil = performance.now() + 60
    const held = carry.held()
    if (!held || held.pointer === event.pointerId) letGo()
  }

  window.addEventListener(
    "pointermove",
    (event) => {
      const held = carry.held()
      if (held) {
        if (held.pointer !== event.pointerId) return
        held.toX = event.clientX
        held.toY = event.clientY
        onMove(event, false)
      } else if (event.pointerType === "mouse") {
        mouse = event
        onMove(event, overKeys)
      } else return
      stage.kick()
    },
    { passive: true, signal },
  )
  document.addEventListener(
    "pointerleave",
    () => {
      mouse = null
      setOverKeys(false)
    },
    { signal },
  )

  window.addEventListener(
    "pointerdown",
    (event) => {
      if (carry.held() || event.button || !event.isPrimary) return
      ignoreClicksUntil = 0
      const { clientX, clientY, pointerId, target } = event
      const spot = isInReach(target) && find(clientX, clientY, event.pointerType === "mouse" ? MOUSE_SLACK : TOUCH_SLACK)
      if (!spot) return
      if (isControl(target)) event.stopPropagation()
      if (event.pointerType !== "touch") {
        event.preventDefault()
        pickUp(spot, pointerId, clientX, clientY)
        return
      }
      // A finger: a quick swipe up or down still scrolls the page.
      stopWaiting()
      show("waiting", true)
      const timer = window.setTimeout(pickUpWaiting, HOLD_FOR)
      waiting = { spot, pointer: pointerId, x: clientX, y: clientY, toX: clientX, toY: clientY, timer }
    },
    { capture: true, signal },
  )
  for (const surface of surfaces) {
    surface.addEventListener(
      "touchmove",
      (event) => {
        if (carry.held()) {
          if (event.cancelable) event.preventDefault()
          return
        }
        if (!waiting) return
        const { clientX, clientY } = event.touches[0]
        const [across, down] = [abs(clientX - waiting.x), abs(clientY - waiting.y)]
        waiting.toX = clientX
        waiting.toY = clientY
        if (across > PULL_BY && across > down * 1.15) {
          if (event.cancelable) event.preventDefault()
          pickUpWaiting()
        } else if (down > PULL_BY) stopWaiting()
      },
      { passive: false, signal },
    )
  }

  window.addEventListener("pointerup", onPointerGone, { capture: true, signal })
  window.addEventListener("pointercancel", onPointerGone, { capture: true, signal })
  keysCanvas.addEventListener("lostpointercapture", onPointerGone, { signal })
  window.addEventListener("blur", letGo, { signal })
  document.addEventListener("visibilitychange", () => document.hidden && letGo(), { signal })
  window.addEventListener("keydown", (event) => event.key === "Escape" && letGo(), { capture: true, signal })
  window.addEventListener("contextmenu", (event) => (carry.held() || waiting) && event.preventDefault(), { signal })

  // While you hold the keys, nothing under them is pressed or selected.
  for (const event of ["mousedown", "selectstart", "dragstart"]) {
    window.addEventListener(
      event,
      (event) => {
        if (!carry.held()) return
        event.preventDefault()
        if (event.type === "mousedown") event.stopPropagation()
      },
      { capture: true, signal },
    )
  }
  window.addEventListener(
    "click",
    (event) => {
      // Enter and Space also send a click, with no presses counted. Those always work.
      if (!event.detail || performance.now() >= ignoreClicksUntil) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    { capture: true, signal },
  )
  signal.addEventListener("abort", () => {
    stopWaiting()
    for (const look of ["can-grab", "holding", "waiting"] as const) show(look, false)
  })

  return {
    letGo,
    /** The keys move under a still mouse, so this is looked at on every frame. */
    look: () => {
      show("holding", carry.held() !== null)
      if (mouse && !carry.held()) setOverKeys(isInReach(mouse.target) && find(mouse.clientX, mouse.clientY, MOUSE_SLACK) !== null)
    },
  }
}
