import { useMemo, useRef, type FocusEvent } from "react"
import { Link } from "react-router"
import { PATHS } from "@/constants/app"
import { useFavorites } from "@/features/favorites/use-favorites"
import { useListings } from "@/features/listings/queries"
import { useMediaQuery } from "@/hooks/use-media-query"
import { places } from "@/services"
import { useReducedMotion } from "./motion/reduced-motion"
import { progress, useScrollEffect } from "./motion/use-scroll-effect"
import { useHas3D, useSpot, type SavedKey } from "./scene-board"

const COLUMNS = [
  {
    title: "Renters",
    links: [
      { to: PATHS.search, label: "Find a place" },
      { to: "/search?types=bedspace", label: "Bedspaces" },
      { to: PATHS.favorites, label: "Saved places" },
    ],
  },
  {
    title: "Towns",
    links: [
      { to: "/search?location=dagupan", label: "Dagupan City" },
      { to: "/search?location=urdaneta", label: "Urdaneta City" },
      { to: "/search?location=lingayen", label: "Lingayen" },
      { to: "/search?location=san-carlos", label: "San Carlos City" },
      { to: "/search?location=alaminos", label: "Alaminos City" },
    ],
  },
  {
    title: "Schools",
    links: [
      { to: PATHS.near("phinma-upang"), label: "PHINMA UPang" },
      { to: PATHS.near("psu-lingayen"), label: "PSU Lingayen" },
      { to: PATHS.near("psu-urdaneta"), label: "PSU Urdaneta" },
      { to: PATHS.near("universidad-de-dagupan"), label: "Universidad de Dagupan" },
      { to: PATHS.schools, label: "All schools" },
    ],
  },
  {
    title: "Landlords",
    links: [
      { to: "/for-landlords", label: "List your property" },
      { to: PATHS.landlord.verification, label: "Get verified" },
      { to: PATHS.landlord.dashboard, label: "Landlord dashboard" },
    ],
  },
  {
    title: "Safety",
    links: [
      { to: "/safety", label: "Renting safely" },
      { to: "/safety#reporting", label: "Report a listing" },
      { to: "/safety#verification", label: "How verification works" },
      { to: PATHS.terms, label: "Terms of Use" },
      { to: PATHS.privacy, label: "Privacy Policy" },
    ],
  },
]

/** As many as fit beside the renter's own keys. */
const MOST_KEYS = 5

/** The renter's keys hang where the page ends, with a small one for each of the last places they saved. */
function LastPeg() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { data: favorites } = useFavorites()
  // The oldest hangs first, so a new one joins the end of the row.
  const ids = useMemo(() => (favorites ?? []).slice(0, MOST_KEYS).map(({ listingId }) => listingId).toReversed(), [favorites])
  const { data: listings } = useListings(ids)
  const keys = useMemo<SavedKey[]>(
    () =>
      ids.flatMap((id) => {
        const listing = listings?.find((one) => one.id === id)
        return listing ? [{ id, rent: listing.priceFrom, town: places.municipalityName(listing.address.municipalityId) }] : []
      }),
    [ids, listings],
  )
  useSpot("saved", () => canvas.current && { canvas: canvas.current, keys })
  return <canvas ref={canvas} className="l-last-peg" />
}

/** How big the last word is when the footer comes into view. */
const WORD_STARTS_AT = 0.22

/**
 * The yellow end of the page. On wide windows it waits underneath while the dark landlord section
 * lifts off it. The word grows to the full width as the end arrives.
 */
export function LandingFooter() {
  const footer = useRef<HTMLElement>(null)
  const word = useRef<HTMLSpanElement>(null)
  const still = useReducedMotion()
  const wide = useMediaQuery("(min-width: 941px)")
  const has3D = useHas3D()
  const canWait = (end: HTMLElement) => wide && !still && end.offsetHeight <= window.innerHeight

  useScrollEffect(() => {
    const [end, wall] = [footer.current, document.getElementById("own")]
    if (!end || !word.current) return
    const screen = window.innerHeight
    const left = document.documentElement.scrollHeight - screen - window.scrollY
    const arrived = still ? 1 : 1 - progress(left, 0, end.offsetHeight)
    word.current.style.transform = arrived === 1 ? "" : `scale(${WORD_STARTS_AT + (1 - WORD_STARTS_AT) * arrived})`

    // Only behind a wall that covers the whole window, and only when the footer can be seen whole.
    const box = wall?.getBoundingClientRect()
    const covered = Boolean(box && box.top <= 0 && box.height >= screen - 1)
    end.dataset.under = String(canWait(end) && covered)
  })

  /** A link reached with the keyboard can still be under the wall, where the browser takes it for visible. */
  const uncover = ({ target, currentTarget }: FocusEvent<HTMLElement>) => {
    const wall = document.getElementById("own")?.getBoundingClientRect().bottom ?? 0
    // The footer may only now be about to slip under the wall, which lifts it to the end of the window.
    const lift = canWait(currentTarget) ? Math.max(0, currentTarget.getBoundingClientRect().bottom - window.innerHeight) : 0
    const covered = wall - target.getBoundingClientRect().top + lift
    if (covered > 0) window.scrollBy({ top: covered + 24, behavior: "instant" })
  }

  return (
    <footer ref={footer} className="l-footer print:hidden" onFocus={uncover}>
      <div className="l-foot">
        <div className="l-foot-lead">
          <h2>Rooms, beds and homes in Pangasinan</h2>
          <p>Never pay a reservation fee before seeing a place in person. Report listings that ask you to.</p>
        </div>
        {COLUMNS.map((column) => (
          <div key={column.title}>
            <h2>{column.title}</h2>
            <ul>
              {column.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="l-fine">
        Demo build: all listings and landlords are fictional. Locations are approximate and walking times are estimates. Photos marked as samples are stock photos.
      </p>
      <div className="l-word" aria-hidden="true">
        <span ref={word}>kasya</span>
        {has3D && <LastPeg />}
      </div>
    </footer>
  )
}
