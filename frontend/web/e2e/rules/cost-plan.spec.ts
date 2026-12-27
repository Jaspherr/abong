import { expect, test } from "@playwright/test"
import { costPlan, moveInEstimate } from "@/lib/move-in"
import type { RentalTerms, RentalUnit } from "@/types"

const terms = (patch: Partial<RentalTerms> = {}): RentalTerms => ({
  advanceMonths: 1,
  depositMonths: 1,
  minimumStayMonths: 5,
  utilitiesIncluded: false,
  utilitiesNote: "",
  ...patch,
})
const bed = (patch: Partial<RentalUnit> = {}) =>
  ({ status: "available", pricing: "per-bed", capacity: 4, occupiedBeds: 1, availableFrom: "2026-01-01", monthlyRent: 2500, ...patch }) as RentalUnit
const whole = (patch: Partial<RentalUnit> = {}) => bed({ pricing: "per-unit", capacity: 2, occupiedBeds: 0, monthlyRent: 7500, ...patch })

test("a bedspace: advance covers the first month, so three months adds two rents", () => {
  const plan = costPlan(bed(), terms())
  expect(plan.advance.amount).toBe(2500)
  expect(plan.deposit.amount).toBe(2500)
  expect(plan.firstPayment.amount).toBe(5000)
  expect(plan.firstThreeMonths.amount).toBe(10000)
})

test("two months' advance leaves one more rent in the first three months", () => {
  const plan = costPlan(whole(), terms({ advanceMonths: 2, depositMonths: 2 }))
  expect(plan.firstPayment.amount).toBe(30000)
  expect(plan.firstThreeMonths.amount).toBe(37500)
})

test("no advance still means three rents, and a long advance is never paid twice", () => {
  expect(costPlan(whole(), terms({ advanceMonths: 0, depositMonths: 0 })).firstPayment.amount).toBe(0)
  expect(costPlan(whole(), terms({ advanceMonths: 0, depositMonths: 0 })).firstThreeMonths.amount).toBe(22500)
  expect(costPlan(whole(), terms({ advanceMonths: 6, depositMonths: 1 })).firstThreeMonths.amount).toBe(52500)
})

test("cost per person splits a whole unit, and is the listed price for a bed", () => {
  const shared = costPlan(whole({ capacity: 3 }), terms(), 3)
  expect(shared.perPerson.monthly).toBe(2500)
  expect(shared.perPerson.firstPayment).toBe(5000)
  expect(shared.perPerson.people).toBe(3)
  const single = costPlan(bed(), terms(), 4)
  expect(single.perPerson).toMatchObject({ monthly: 2500, firstPayment: 5000, people: 1 })
})

test("people sharing stays between one and what the unit holds, and splits round up", () => {
  expect(costPlan(whole({ capacity: 2 }), terms(), 9).perPerson.people).toBe(2)
  expect(costPlan(whole({ capacity: 2 }), terms(), 0).perPerson.people).toBe(1)
  // Rounding down would leave the group short.
  expect(costPlan(whole({ capacity: 3, monthlyRent: 7000 }), terms(), 3).perPerson.monthly).toBe(2334)
})

test("each line says where its number comes from", () => {
  const plan = costPlan(bed(), terms())
  expect(plan.rent.source).toBe("confirmed")
  expect(plan.advance.source).toBe("confirmed")
  expect(plan.deposit.source).toBe("confirmed")
  expect(plan.firstPayment.source).toBe("estimated")
  expect(plan.firstThreeMonths.source).toBe("estimated")
  expect(plan.utilities.source).toBe("ask")
  expect(costPlan(bed(), terms({ utilitiesIncluded: true })).utilities.source).toBe("confirmed")
})

test("the listing's move-in estimate is the first payment for its cheapest open room", () => {
  const units = [bed({ monthlyRent: 2000, occupiedBeds: 4 }), bed({ monthlyRent: 2500 }), whole()]
  const estimate = moveInEstimate({ units, terms: terms(), priceFrom: 2500, pricingBasis: "per-bed" })
  expect(estimate.total).toBe(5000)
  expect(estimate.total).toBe(costPlan(units[1], terms()).firstPayment.amount)
})
