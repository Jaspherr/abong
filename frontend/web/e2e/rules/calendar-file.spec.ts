import { expect, test } from "@playwright/test"
import { viewingCalendarFile } from "@/lib/calendar-file"

const NOW = Date.parse("2026-12-27T04:00:00Z")
const file = (patch = {}) =>
  viewingCalendarFile(
    { id: "v-1", date: "2027-01-05", time: "14:00", place: "Santos Boarding House", address: "Arellano St., Brgy. Poblacion Oeste, Dagupan City", landlord: "Teresita Santos", ...patch },
    NOW,
  )

test("starts at the Manila time, written in UTC, and lasts an hour", () => {
  expect(file()).toContain("DTSTART:20270105T060000Z")
  expect(file()).toContain("DTEND:20270105T070000Z")
  expect(file()).toContain("DTSTAMP:20261227T040000Z")
  // 7 AM in Manila is still the day before in UTC.
  expect(file({ time: "07:00" })).toContain("DTSTART:20270104T230000Z")
})

test("is a complete calendar with CRLF line ends", () => {
  const lines = file().split("\r\n")
  expect(lines[0]).toBe("BEGIN:VCALENDAR")
  expect(lines).toContain("VERSION:2.0")
  expect(lines).toContain("BEGIN:VEVENT")
  expect(lines).toContain("END:VEVENT")
  expect(lines.at(-2)).toBe("END:VCALENDAR")
  expect(file().replace(/\r\n/g, "")).not.toMatch(/[\r\n]/)
})

test("the same viewing keeps its ID, so a new time replaces the old event", () => {
  const uid = (text: string) => /UID:(.+)/.exec(text)?.[1]
  expect(uid(file())).toBe(uid(file({ date: "2027-01-06" })))
  expect(uid(file())).not.toBe(uid(file({ id: "v-2" })))
})

test("commas, semicolons, backslashes and new lines are escaped", () => {
  const text = file({ place: "A; B, C\\D\nE" }).replace(/\r\n /g, "")
  expect(text).toContain("SUMMARY:Viewing: A\\; B\\, C\\\\D\\nE")
  expect(text).toContain("LOCATION:Arellano St.\\, Brgy. Poblacion Oeste\\, Dagupan City")
})

test("no line is longer than 75 bytes", () => {
  const text = file({ place: "Ñ".repeat(120) })
  for (const line of text.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  expect(text.replace(/\r\n /g, "")).toContain("Ñ".repeat(120))
})
