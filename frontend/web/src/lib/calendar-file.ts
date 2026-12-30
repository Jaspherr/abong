import { manilaMoment } from "./manila-time"

const VISIT_MS = 60 * 60 * 1000
const MAX_LINE_BYTES = 75

const utc = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, "")
const escapeText = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n")

/** Calendar files wrap long lines at 75 bytes; each continuation starts with a space. */
function fold(line: string) {
  const encoder = new TextEncoder()
  const parts: string[] = []
  let current = ""
  for (const ch of line) {
    if (encoder.encode(current + ch).length > MAX_LINE_BYTES) {
      parts.push(current)
      current = " "
    }
    current += ch
  }
  return [...parts, current].join("\r\n")
}

/** A viewing as an .ics file that phone and computer calendars can open. */
export function viewingCalendarFile(
  viewing: { id: string; date: string; time: string; place: string; address: string; landlord: string },
  now = Date.now(),
) {
  const start = manilaMoment(viewing.date, viewing.time)
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kasya//Viewings//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    // Still the app's old name: calendars match events by this ID, so changing it would duplicate viewings already added.
    `UID:viewing-${viewing.id}@abong`,
    `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(start)}`,
    `DTEND:${utc(start + VISIT_MS)}`,
    `SUMMARY:${escapeText(`Viewing: ${viewing.place}`)}`,
    `LOCATION:${escapeText(viewing.address)}`,
    `DESCRIPTION:${escapeText(`Meet ${viewing.landlord}. Pay nothing until you've seen the place and signed an agreement.`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n")
}
