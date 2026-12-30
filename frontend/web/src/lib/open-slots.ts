/** How far apart the next lit window is, so they look scattered and not filled in from one corner. */
const SCATTER = 23

/** Which of a drawing's windows are lit: one for each open slot, or all of them when there are more slots than windows. */
export function litWindows(open: number, windows: number): boolean[] {
  const lit = Array.from({ length: windows }, () => false)
  for (let i = 0; i < Math.min(open, windows); i++) {
    let at = (i * SCATTER) % windows
    while (lit[at]) at = (at + 1) % windows
    lit[at] = true
  }
  return lit
}
