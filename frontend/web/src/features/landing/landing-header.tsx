import { useRef, useState } from "react"
import { Link } from "react-router"
import { MenuSheet, NavCount } from "@/components/layout/menu-sheet"
import { useSiteNav } from "@/components/layout/use-site-nav"
import { UserMenu } from "@/components/layout/user-menu"
import { BRAND, PATHS } from "@/constants/app"
import { homeForRole, useAuth } from "@/features/auth/auth-context"
import { useFavoriteIds } from "@/features/favorites/use-favorites"
import { glideTo } from "./motion/go-to"
import { SAVED_RING } from "./places/fly-key"

const SECTIONS = [
  { id: "find", label: "Find a place" },
  { id: "campus", label: "Near campus" },
  { id: "cost", label: "Move-in cost" },
  { id: "own", label: "For landlords" },
]

/** Up to three keys on the ring, the middle one first. The first is always there. */
const RING_KEYS = [
  { path: "M14 14.5V27M14 26h3.2M14 22h2.4", turn: 0 },
  { path: "M14 14.5V26M14 25h3M14 21.5h2.2", turn: 38 },
  { path: "M14 14.5V26M14 25h-3M14 21.5h-2.2", turn: -38 },
]

/** Saved places, as a ring that gains a key for each one. */
function SavedLink() {
  const count = useFavoriteIds().size
  return (
    <Link to={PATHS.favorites} className="l-saved">
      <svg className="l-ring" viewBox="0 0 28 30" aria-hidden="true" {...{ [SAVED_RING]: "" }}>
        <g>
          <circle cx="14" cy="8" r="6.2" />
          {RING_KEYS.map(({ path, turn }, index) => (
            <g key={turn} transform={`rotate(${turn} 14 9)`}>
              <path d={path} data-on={index === 0 || count > index} />
            </g>
          ))}
        </g>
      </svg>
      <span className="max-[359px]:sr-only">Saved</span>
      <span className="l-count">
        {count}
        <span className="sr-only"> {count === 1 ? "place" : "places"}</span>
      </span>
    </Link>
  )
}

/** One line slides between the links it's given, under the one being pointed at or focused. */
function useSlidingLine() {
  const ref = useRef<HTMLElement>(null)
  const [line, setLine] = useState<{ on: boolean; transform?: string }>({ on: false })
  const moveTo = (event: { target: EventTarget }) => {
    const link = (event.target as Element).closest?.("a")
    if (!link || !ref.current?.contains(link)) return
    setLine({ on: true, transform: `translate(${link.offsetLeft}px, ${link.offsetTop + link.offsetHeight / 2 + 15}px) scaleX(${link.offsetWidth / 100})` })
  }
  const hide = () => setLine((last) => ({ ...last, on: false }))
  return {
    nav: { ref, onPointerOver: moveTo, onFocus: moveTo, onPointerLeave: hide, onBlur: hide },
    line: <span className="l-nav-line" data-on={line.on} style={{ transform: line.transform }} aria-hidden="true" />,
  }
}

/** On the yellow, and it scrolls away with it. */
export function LandingHeader() {
  const { user } = useAuth()
  const groups = useSiteNav()
  const account = groups.find((group) => group.id === "account")
  const sections = useSlidingLine()
  const own = useSlidingLine()

  return (
    <header className="l-header print:hidden" data-signed-in={user ? "" : undefined}>
      <Link to={user && user.role !== "renter" ? homeForRole(user.role) : PATHS.home} className="l-logo" aria-label={`${BRAND.name} home`}>
        <svg viewBox="0 0 26 30" aria-hidden="true">
          <path d="M0 30V13a13 13 0 0 1 26 0v17h-8V14a5 5 0 0 0-10 0v16z" fill="currentColor" />
        </svg>
        kasya
      </Link>

      <nav aria-label="On this page" className="l-nav" {...sections.nav}>
        {SECTIONS.map(({ id, label }) => (
          <a key={id} href={`#${id}`} onClick={glideTo(id)}>
            {label}
          </a>
        ))}
        {sections.line}
      </nav>

      {account && (
        <nav aria-label={account.label} className="l-nav l-nav-role" {...own.nav}>
          {account.items
            // Saved has its own ring beside these.
            .filter((item) => !item.compact && item.to !== PATHS.favorites)
            .map((item) => (
              <Link key={item.to} to={item.to}>
                {item.label}
                <NavCount item={item} />
              </Link>
            ))}
          {own.line}
        </nav>
      )}

      {(!user || user.role === "renter") && <SavedLink />}
      {user ? (
        <UserMenu />
      ) : (
        <Link to={PATHS.login} className="l-button">
          Sign in
        </Link>
      )}
      <MenuSheet groups={groups} className="l-menu" />
    </header>
  )
}
