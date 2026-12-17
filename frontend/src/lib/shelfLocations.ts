import type { ShelfLocation } from '../api/types'

/**
 * Turns the shelf locations of the copies on the shelf into one phrase a reader can act on,
 * for example "A-12 (2 copies) and B-03". Empty when nothing is shelved.
 */
export function describeShelfLocations(locations: ShelfLocation[]): string {
  const parts = locations
    .filter((location) => location.shelfLocation.trim() !== '')
    .map((location) =>
      location.availableCopies > 1 ? `${location.shelfLocation} (${location.availableCopies} copies)` : location.shelfLocation,
    )
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0]
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}
