/** A free name for a copy of a room: "Room 101" gives "Room 102", "Studio A" gives "Studio B". */
export function nextUnitName(name: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()))
  const free = (candidate: string) => !used.has(candidate.toLowerCase())

  const number = /^(.*?)(\d+)$/.exec(name)
  if (number) {
    const [, stem, digits] = number
    for (let n = Number(digits) + 1; ; n++) {
      const candidate = stem + String(n).padStart(digits.length, "0")
      if (free(candidate)) return candidate
    }
  }

  const letter = /^(.*\s)([A-Y])$/.exec(name)
  if (letter) {
    for (let code = letter[2].charCodeAt(0) + 1; code <= 90; code++) {
      const candidate = letter[1] + String.fromCharCode(code)
      if (free(candidate)) return candidate
    }
  }

  for (let n = 1; ; n++) {
    const candidate = `${name} copy${n > 1 ? ` ${n}` : ""}`
    if (free(candidate)) return candidate
  }
}
