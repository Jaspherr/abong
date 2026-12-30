import { expect, test } from "@playwright/test"
import { keyCuts, keyEdgePath, type KeyAnswers } from "@/lib/key-cuts"

const answers = (patch: Partial<KeyAnswers> = {}): KeyAnswers => ({ rent: 3000, cash: 6000, people: 1, schoolIndex: null, kindIndex: null, ...patch })

test("the cheapest answers cut deepest, and no cut goes past its share of the blade", () => {
  expect(keyCuts(answers({ rent: 1500, cash: 1500 })).slice(0, 2)).toEqual([0.17, 0.17])
  expect(keyCuts(answers({ rent: 15_000, cash: 40_000 }))[0]).toBeCloseTo(0.035, 6)
  expect(keyCuts(answers({ rent: 15_000, cash: 40_000 }))[1]).toBeCloseTo(0.035, 6)
})

test("a higher rent or more cash always cuts a little less", () => {
  const at = (rent: number) => keyCuts(answers({ rent }))[0]
  expect(at(2000)).toBeGreaterThan(at(3000))
  expect(at(3000)).toBeGreaterThan(at(9000))
  const cash = (amount: number) => keyCuts(answers({ cash: amount }))[1]
  expect(cash(3000)).toBeGreaterThan(cash(20_000))
})

test("people, school and kind each have their own cut", () => {
  expect(keyCuts(answers())[2]).toBeCloseTo(0.05, 6)
  expect(keyCuts(answers({ people: 8 }))[2]).toBeCloseTo(0.169, 6)
  expect(keyCuts(answers())[3]).toBe(0.1)
  expect(keyCuts(answers({ schoolIndex: 0 }))[3]).toBeCloseTo(0.045, 6)
  expect(keyCuts(answers({ schoolIndex: 10 }))[3]).toBeCloseTo(0.17, 6)
  expect(keyCuts(answers())[4]).toBe(0.08)
  // The kinds are counted after "Everything", so the first of them is 1.
  expect(keyCuts(answers({ kindIndex: 0 }))[4]).toBeCloseTo(0.0565, 6)
  expect(keyCuts(answers({ kindIndex: 7 }))[4]).toBeCloseTo(0.172, 6)
})

test("a saved workplace that isn't in the school list cuts like no school", () => {
  expect(keyCuts(answers({ schoolIndex: -1 }))[3]).toBe(0.1)
})

test("the dividing line has the same five cuts and reaches the far edge", () => {
  const path = keyEdgePath([0.1, 0.1, 0.1, 0.1, 0.1], 800)
  expect(path.startsWith("M0 2")).toBe(true)
  expect(path.endsWith("H800")).toBe(true)
  // Each cut goes down to its floor and back up.
  expect(path.match(/11\.5H/g)).toHaveLength(5)
})
