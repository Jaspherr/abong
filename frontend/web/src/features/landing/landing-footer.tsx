import { useRef, type FocusEvent } from "react"
import { Link } from "react-router"
import { PATHS } from "@/constants/app"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useReducedMotion } from "./motion/reduced-motion"
import { progress, useScrollEffect } from "./motion/use-scroll-effect"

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

/** A link reached with the keyboard can still be under the wall, where the browser takes it for visible. */
function uncover({ target }: FocusEvent) {
  const wall = document.getElementById("own")?.getBoundingClientRect().bottom ?? 0
  const covered = wall - target.getBoundingClientRect().top
  if (covered > 0) window.scrollBy({ top: covered + 24, behavior: "instant" })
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
    end.dataset.under = String(wide && !still && covered && end.offsetHeight <= screen)
  })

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
      </div>
    </footer>
  )
}
