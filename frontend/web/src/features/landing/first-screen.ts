/*
 * What the hero shows before the 3D is ready. index.html shows the same while the app's scripts are
 * on their way (build-plugins/landing-start.ts), so nothing in here may need them.
 */

/** In lines and words. */
export const HEADLINE = [
  ["Find", "one"],
  ["that", "fits"],
]
export const LEAD = "Your numbers cut your key. Places it fits grow. The rest step back, and each one says why."

/** The keys at rest. Smaller keys in a taller window show less depth, so phones have their own picture. */
export const KEYS = { src: "/landing/hero-keys-still.webp", width: 1000, height: 813 }
export const KEYS_ON_PHONES = { srcSet: "/landing/hero-keys-still-phone.webp", media: "(max-width: 860px)", width: 824, height: 651 }
