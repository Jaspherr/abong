/** Latitude, then longitude. */
type Point = readonly [lat: number, lng: number]

/**
 * Pangasinan's outline, simplified by hand: the west coast, round Bolinao, along the gulf, then the
 * land border from La Union clockwise back to Zambales. Good enough to recognise, not to measure from.
 */
export const PROVINCE: readonly Point[] = [
  // West coast, going north round Dasol Bay
  [15.8, 119.87], [15.865, 119.895], [15.92, 119.87], [15.96, 119.845], [15.925, 119.8], [15.97, 119.752], [16.03, 119.765], [16.12, 119.76], [16.19, 119.78], [16.27, 119.77], [16.32, 119.785],
  // Bolinao, Santiago Island and Anda
  [16.37, 119.85], [16.43, 119.91], [16.42, 119.96], [16.35, 119.97], [16.33, 120.0], [16.27, 120.02], [16.2, 119.99],
  // Round the gulf, from Alaminos past Sual to San Fabian
  [16.18, 120.05], [16.13, 120.1], [16.08, 120.095], [16.05, 120.12], [16.04, 120.2], [16.055, 120.29], [16.085, 120.35], [16.12, 120.385], [16.18, 120.41],
  // Borders with La Union, Benguet and Nueva Vizcaya
  [16.19, 120.45], [16.22, 120.51], [16.165, 120.56], [16.16, 120.66], [16.19, 120.76], [16.18, 120.84], [16.11, 120.88],
  // Nueva Ecija and Tarlac
  [16.0, 120.91], [15.93, 120.92], [15.87, 120.87], [15.81, 120.82], [15.85, 120.77], [15.84, 120.7], [15.82, 120.58], [15.76, 120.53], [15.73, 120.47], [15.735, 120.4], [15.73, 120.35], [15.66, 120.32],
  // Zambales
  [15.62, 120.25], [15.7, 120.21], [15.78, 120.14], [15.81, 120.12], [15.87, 120.03], [15.82, 119.98], [15.805, 119.92],
]

const SMALLEST = 10
const LARGEST = 26

const HIGHEST = 12
/** Low enough to tell from a full town, but clearly off the ground. */
const LOWEST = 3

/** Pixels a town stands above the map: more open slots, higher. */
export const raisedBy = (open: number, most: number) => (open > 0 && most > 0 ? Math.round(LOWEST + Math.sqrt(open / most) * (HIGHEST - LOWEST)) : 0)

/** Pixels across for a town's dot. Its area, not its width, follows the number of open slots. */
export const dotSize = (open: number, most: number) => Math.round(SMALLEST + (most > 0 ? Math.sqrt(open / most) : 0) * (LARGEST - SMALLEST))
