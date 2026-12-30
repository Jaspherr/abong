import { CanvasTexture, SRGBColorSpace } from "three"
import { createTag, drawPeso, PRINT, PRINT_FONTS } from "./hardware"
import { INK, type Materials } from "./materials"
import { floor, max } from "./maths"

/** The size of the digits, and the line they stand on, in pixels of the picture. */
const DIGITS = 184
const BASELINE = 184

function side() {
  const canvas = document.createElement("canvas")
  canvas.width = PRINT.width
  canvas.height = PRINT.height
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 8
  texture.colorSpace = SRGBColorSpace
  const context = canvas.getContext("2d")!
  context.fillStyle = INK
  return { context, texture }
}

/** The tag on the landlord's ring. The rent rolls on its front, and "Full" waits on its back. */
export function createRentTag({ card }: Materials) {
  const [front, back] = [side(), side()]
  let printed = -1
  let full: boolean | null = null

  return {
    object: createTag(card, front.texture, back.texture),
    printed: () => printed,
    /** Prints the rent. Between two amounts the hundreds and thousands are halfway around. */
    print: (rent: number) => {
      if (rent === printed) return
      printed = rent
      const { context, texture } = front
      context.clearRect(0, 0, PRINT.width, PRINT.height)
      context.textAlign = "left"
      context.font = `750 ${DIGITS}px ${PRINT_FONTS.price}`
      const hundreds = (rent / 100) % 10
      const thousands = floor(rent / 1000) + max(0, hundreds - 9)
      const digit = context.measureText("0").width * 0.99
      const comma = context.measureText(",").width
      const letter = context.measureText("P").width
      const gap = DIGITS * 0.07
      let x = (PRINT.width - (letter + gap + digit * 4 + comma)) / 2

      x = drawPeso(context, x, BASELINE, DIGITS)
      const roll = (value: number) => {
        const whole = floor(value + 1e-6)
        const on = max(0, value - whole)
        const height = DIGITS * 1.02
        context.save()
        context.beginPath()
        context.rect(x - 6, BASELINE - DIGITS * 0.86, digit + 12, height)
        context.clip()
        context.textAlign = "center"
        context.fillText(String(whole % 10), x + digit / 2, BASELINE - on * height)
        if (on > 0.001) context.fillText(String((whole + 1) % 10), x + digit / 2, BASELINE + (1 - on) * height)
        context.restore()
        x += digit
      }
      roll(thousands)
      context.fillText(",", x, BASELINE)
      x += comma
      roll(hundreds)
      context.textAlign = "center"
      for (let i = 0; i < 2; i++) {
        context.fillText("0", x + digit / 2, BASELINE)
        x += digit
      }
      context.font = `600 76px ${PRINT_FONTS.words}`
      context.fillText("per person", PRINT.width / 2, 306)
      texture.needsUpdate = true
    },
    printBack: (isFull: boolean) => {
      if (isFull === full) return
      full = isFull
      const { context, texture } = back
      context.clearRect(0, 0, PRINT.width, PRINT.height)
      if (isFull) {
        context.textAlign = "center"
        context.font = `750 250px ${PRINT_FONTS.price}`
        context.fillText("Full", PRINT.width / 2, 262)
      }
      texture.needsUpdate = true
    },
  }
}
