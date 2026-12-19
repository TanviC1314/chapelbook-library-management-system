import { describe, expect, it } from 'vitest'
import { describeReadingHistory } from './readingHistory'
import { formatDate } from './format'

const borrowedAt = '2026-03-02T10:00:00Z'
const returnedAt = '2026-03-16T10:00:00Z'

describe('describeReadingHistory', () => {
  it('says nothing while the answer is still loading', () => {
    expect(describeReadingHistory(undefined)).toBe('')
  })

  it('says nothing when the reader has never borrowed the title', () => {
    expect(describeReadingHistory({ timesBorrowed: 0, lastBorrowedAt: null, lastReturnedAt: null })).toBe('')
  })

  it('names the return date of a single past loan', () => {
    expect(describeReadingHistory({ timesBorrowed: 1, lastBorrowedAt: borrowedAt, lastReturnedAt: returnedAt })).toBe(
      `You borrowed this before and returned it on ${formatDate(returnedAt)}.`,
    )
  })

  it('counts repeat loans and names the most recent return', () => {
    expect(describeReadingHistory({ timesBorrowed: 3, lastBorrowedAt: borrowedAt, lastReturnedAt: returnedAt })).toBe(
      `You have borrowed this 3 times, most recently returning it on ${formatDate(returnedAt)}.`,
    )
  })

  it('stays quiet when the only loan is the copy the reader has out right now', () => {
    expect(describeReadingHistory({ timesBorrowed: 1, lastBorrowedAt: borrowedAt, lastReturnedAt: null })).toBe('')
  })

  it('still counts earlier loans while a copy is out', () => {
    expect(describeReadingHistory({ timesBorrowed: 2, lastBorrowedAt: borrowedAt, lastReturnedAt: null })).toBe(
      `You have borrowed this 2 times, the last time on ${formatDate(borrowedAt)}.`,
    )
  })

  it('ignores a count that arrives without a date', () => {
    expect(describeReadingHistory({ timesBorrowed: 2, lastBorrowedAt: null, lastReturnedAt: null })).toBe('')
  })
})
