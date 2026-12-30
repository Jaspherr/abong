/** Widths of the smaller copies kept beside each sample photo. `npm run photos -w @kasya/web` makes them. */
export const PHOTO_WIDTHS = [320, 640] as const

const ORIGINAL_WIDTH = 960

/** The sizes of a sample photo a browser can choose from. Photos people upload have only one. */
export function photoSrcSet(src: string) {
  const file = /^\/photos\/([\w-]+\.webp)$/.exec(src)?.[1]
  if (!file) return undefined
  return [...PHOTO_WIDTHS.map((width) => `/photos/${width}/${file} ${width}w`), `${src} ${ORIGINAL_WIDTH}w`].join(", ")
}
