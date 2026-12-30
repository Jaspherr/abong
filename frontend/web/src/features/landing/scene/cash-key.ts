import type { SceneBoard } from "../scene-board"
import { abs, clamp, inSteps, max, sin } from "./maths"
import type { Stage } from "./stage"
import { type Pose, turned } from "./travelling-key"

/** The renter's key hanging from the line of the cash they have. It swings when the line is dragged. */
export function createCashKey(stage: Stage, board: SceneBoard) {
  let sway = 0
  let speed = 0
  let lineAt: number | null = null
  let lineSpeed = 0

  return {
    here: () => board.get("cash") !== null,
    swinging: () => abs(speed) + abs(sway) > 0.004,
    pose: (): Pose => {
      const { line, amount } = board.get("cash")!
      const unit = window.innerWidth > 860 ? 52 : 44
      return {
        x: line.getBoundingClientRect().left,
        y: amount.getBoundingClientRect().bottom + unit * 0.52,
        z: 10,
        unit,
        turn: turned(0, 0.35 + sway * 0.5, sway),
        ring: 0.72,
        shade: 0.2,
        wall: -22,
      }
    },
    /** One frame. True while it swings. */
    step: (seconds: number) => {
      const line = board.get("cash")?.line.getBoundingClientRect()
      if (!line || stage.still || line.top > window.innerHeight + 300 || line.bottom < -300) {
        lineAt = null
        sway = speed = lineSpeed = 0
        return false
      }
      const now = (line.left - (lineAt ?? line.left)) / max(seconds, 0.008)
      const jolt = clamp((now - lineSpeed) / 52, -60, 60)
      lineSpeed = now
      lineAt = line.left
      inSteps(seconds, (each) => {
        speed += (-46 * sin(sway) - 2.6 * speed - jolt * 0.9 + clamp(stage.scrollSpeed() * 0.02, -1, 1)) * each
        sway = clamp(sway + speed * each, -1.2, 1.2)
      })
      if (abs(speed) + abs(sway) >= 0.003) return true
      sway = speed = 0
      return false
    },
  }
}
