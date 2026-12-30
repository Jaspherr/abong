import type { Fit } from "@/lib/fit"
import { Peso } from "../peso"
import { priceUnit } from "./price-unit"

export function Price({ fit, people }: { fit: Fit; people: number }) {
  return (
    <p className="l-price">
      <Peso amount={fit.each} /> <small>{priceUnit(fit.basis, people)}</small>
    </p>
  )
}
