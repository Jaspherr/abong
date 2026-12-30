import { useEffect, useInsertionEffect, useLayoutEffect, useState } from "react"
import { Outlet } from "react-router"
import { Ground } from "@/features/landing/ground"
import { LandingFooter } from "@/features/landing/landing-footer"
import { LandingHeader } from "@/features/landing/landing-header"
import { prefersReducedMotion } from "@/features/landing/motion/reduced-motion"
import { SceneProvider } from "@/features/landing/scene-provider"
import "@/features/landing/landing.css"
import { endLandingStart, hasLandingStart } from "./landing-start"

/** The entrance plays once a visit, not each time someone comes back to this page. */
let entrancePlayed = false

function useEntrance() {
  const [plays, setPlays] = useState(() => !entrancePlayed && !window.location.hash && !prefersReducedMotion())
  useEffect(() => {
    entrancePlayed = true
    // Opened further down, everything is already in place. A frame later the router has restored the position.
    const frame = requestAnimationFrame(() => {
      if (window.scrollY > 0) setPlays(false)
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return plays
}

/**
 * Puts the landing page's tokens on the whole document, so menus, lists and toasts outside this tree
 * get them too. It has to be there before anything on the page measures itself, or the browser works
 * out the whole layout twice.
 */
function useLandingLook() {
  useInsertionEffect(() => {
    const root = document.documentElement
    root.dataset.landing = ""
    return () => {
      delete root.dataset.landing
    }
  }, [])
}

/** The page takes the early headline's place, at the point its entrance had got to. True when there was one. */
function useEarlyHeadline() {
  const [early] = useState(hasLandingStart)
  useLayoutEffect(() => {
    const ahead = endLandingStart()
    if (ahead) document.querySelector<HTMLElement>(".l-page")?.style.setProperty("--l-ahead", `${Math.round(ahead)}ms`)
  }, [])
  return early
}

function LandingLayout() {
  useLandingLook()
  const early = useEarlyHeadline()
  const enters = useEntrance()

  return (
    <SceneProvider className="l-page" data-entrance={enters && early ? "early" : enters}>
      <a href="#main" className="sr-only z-50 rounded-lg bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <Ground />
      <LandingHeader />
      <main id="main" className="l-main">
        <Outlet />
      </main>
      <LandingFooter />
    </SceneProvider>
  )
}

export { LandingLayout as Component }
