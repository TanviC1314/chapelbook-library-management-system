import { describe, expect, it } from 'vitest'
import { describeShelfLocations } from './shelfLocations'

describe('describeShelfLocations', () => {
  it('is empty when nothing is on the shelf', () => {
    expect(describeShelfLocations([])).toBe('')
  })

  it('names a single location without a count', () => {
    expect(describeShelfLocations([{ shelfLocation: 'A-12', availableCopies: 1 }])).toBe('A-12')
  })

  it('adds the count when several copies sit at the same place', () => {
    expect(describeShelfLocations([{ shelfLocation: 'A-12', availableCopies: 3 }])).toBe('A-12 (3 copies)')
  })

  it('joins two locations with "and"', () => {
    expect(
      describeShelfLocations([
        { shelfLocation: 'A-12', availableCopies: 2 },
        { shelfLocation: 'B-03', availableCopies: 1 },
      ]),
    ).toBe('A-12 (2 copies) and B-03')
  })

  it('separates three or more locations with commas and a final "and"', () => {
    expect(
      describeShelfLocations([
        { shelfLocation: 'A-12', availableCopies: 1 },
        { shelfLocation: 'B-03', availableCopies: 1 },
        { shelfLocation: 'C-07', availableCopies: 4 },
      ]),
    ).toBe('A-12, B-03 and C-07 (4 copies)')
  })

  it('ignores a blank location rather than printing an empty shelf mark', () => {
    expect(
      describeShelfLocations([
        { shelfLocation: '   ', availableCopies: 1 },
        { shelfLocation: 'B-03', availableCopies: 1 },
      ]),
    ).toBe('B-03')
  })
})
