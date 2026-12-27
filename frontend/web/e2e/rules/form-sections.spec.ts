import { expect, test } from "@playwright/test"
import { sectionState } from "@/features/landlord/form-sections"

test("a section with missing answers isn't finished, opened or not", () => {
  expect(sectionState({ missing: true, onlyDefaults: true, seen: false })).toBe("unfinished")
  expect(sectionState({ missing: true, onlyDefaults: false, seen: true })).toBe("unfinished")
})

test("a section the landlord hasn't looked at asks to be checked, however complete it is", () => {
  expect(sectionState({ missing: false, onlyDefaults: true, seen: false })).toBe("check-defaults")
  expect(sectionState({ missing: false, onlyDefaults: true, seen: true })).toBe("done")
  expect(sectionState({ missing: false, onlyDefaults: false, seen: false })).toBe("done")
})
