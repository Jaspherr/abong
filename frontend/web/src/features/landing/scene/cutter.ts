import type { KeyCuts } from "@/lib/key-cuts"
import { abs, inSteps } from "./maths"
import type { RenterKey } from "./renter-key"

/** Moves the teeth of a key to a new depth instead of letting them jump. */
export function createCutter(key: RenterKey, cuts: KeyCuts) {
  let goal: readonly number[] = cuts
  const depths = [...cuts]
  const speeds = depths.map(() => 0)
  return {
    to: (next: KeyCuts) => {
      goal = next
    },
    /** One frame. True while the teeth are moving. */
    step: (seconds: number, atOnce: boolean) => {
      let movement = 0
      for (let i = 0; i < depths.length; i++) {
        movement += abs(goal[i] - depths[i])
        if (atOnce) {
          depths[i] = goal[i]
          continue
        }
        inSteps(seconds, (each) => {
          speeds[i] += ((goal[i] - depths[i]) * 210 - speeds[i] * 21) * each
          depths[i] += speeds[i] * each
        })
        movement += abs(speeds[i])
      }
      if (movement < 0.0009) return false
      key.cut(depths)
      return !atOnce
    },
  }
}
