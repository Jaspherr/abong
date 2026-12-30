import { useMediaQuery } from "@/hooks/use-media-query"

const QUERY = "(prefers-reduced-motion: reduce)"

export const prefersReducedMotion = () => window.matchMedia(QUERY).matches
export const useReducedMotion = () => useMediaQuery(QUERY)
