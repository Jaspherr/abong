import type { Fit } from "@/lib/fit"

/** How a price is charged, in words. */
export function priceUnit(basis: Fit["basis"], people: number) {
  if (basis === "bed") return "per person"
  return basis === "split" ? `each, split ${people} ways` : "a month"
}
