import { expect, test } from "@playwright/test"
import { nextUnitName } from "@/lib/unit-name"

test("a copied room gets the next free name", () => {
  expect(nextUnitName("Room 101", ["Room 101"])).toBe("Room 102")
  expect(nextUnitName("Room 101", ["Room 101", "Room 102", "Room 103"])).toBe("Room 104")
  expect(nextUnitName("Room 09", ["Room 09"])).toBe("Room 10")
  expect(nextUnitName("Studio A", ["Studio A", "studio b"])).toBe("Studio C")
})

test("a name with nothing to count on says it is a copy", () => {
  expect(nextUnitName("Master bedroom", ["Master bedroom"])).toBe("Master bedroom copy")
  expect(nextUnitName("Master bedroom", ["Master bedroom", "Master bedroom copy"])).toBe("Master bedroom copy 2")
  expect(nextUnitName("Unit Z", ["Unit Z"])).toBe("Unit Z copy")
})
