import funnelDisplay from "@fontsource-variable/funnel-display/files/funnel-display-latin-wght-normal.woff2?url"
import funnelSans from "@fontsource-variable/funnel-sans/files/funnel-sans-latin-wght-normal.woff2?url"
import { preload } from "react-dom"

/**
 * The landing page's two fonts. Ask for them before its stylesheet arrives: once that has named
 * them, the browser no longer matches a preload to them and it's wasted.
 */
export function preloadLandingFonts() {
  for (const font of [funnelDisplay, funnelSans]) preload(font, { as: "font", type: "font/woff2", crossOrigin: "anonymous" })
}
