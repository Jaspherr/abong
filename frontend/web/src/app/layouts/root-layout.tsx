import { useEffect } from "react"
import { Outlet, ScrollRestoration, useLocation } from "react-router"
import { SCROLL_STORAGE_KEY, forgetPositionOnLoad, returnToPosition, scrollKey } from "./scroll-positions"

// Before the first render, because ScrollRestoration reads the saved positions as it mounts.
forgetPositionOnLoad()

/** Moves focus to the main region on navigation so screen-reader users hear the new page. */
function useRouteFocus() {
  const { pathname } = useLocation()
  useEffect(() => {
    const main = document.getElementById("main")
    if (!main) return
    main.setAttribute("tabindex", "-1")
    main.focus({ preventScroll: true })
  }, [pathname])
}

export function RootLayout() {
  useRouteFocus()
  useEffect(returnToPosition, [])
  return (
    <>
      <Outlet />
      <ScrollRestoration getKey={scrollKey} storageKey={SCROLL_STORAGE_KEY} />
    </>
  )
}
