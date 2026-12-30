export const { abs, asin, atan2, ceil, cos, exp, floor, hypot, max, min, PI, round, sign, sin } = Math

export const clamp = (value: number, low = 0, high = 1) => min(high, max(low, value))
export const lerp = (from: number, to: number, share: number) => from + (to - from) * share
/** Starts and ends gently. */
export const smooth = (share: number) => share * share * (3 - 2 * share)
/** How much of the way to go this frame to close in at `rate`, whatever the frame rate is. */
export const closing = (seconds: number, rate: number) => 1 - exp(-seconds * rate)
/** A spring flies apart when it moves too far at once, so a slow screen's long frames are taken in short steps. */
export const inSteps = (seconds: number, move: (each: number) => void) => {
  const steps = max(1, ceil(seconds / 0.034))
  for (let step = 0; step < steps; step++) move(seconds / steps)
}
/** How far `value` has got from `from` to `to`, kept between 0 and 1. */
export const between = (value: number, from: number, to: number) => clamp((value - from) / (to - from))
