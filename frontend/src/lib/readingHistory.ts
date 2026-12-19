import type { ReadingHistory } from '../api/types'
import { formatDate } from './format'

/**
 * One sentence telling a reader they have had this title before, so they do not borrow it twice by
 * accident. Empty while the answer is loading, when they have never borrowed it, or when the loan
 * they have now is their first — the page already says that copy is out to them.
 */
export function describeReadingHistory(history: ReadingHistory | undefined): string {
  if (!history || history.timesBorrowed === 0 || history.lastBorrowedAt === null) return ''
  if (history.lastReturnedAt === null) {
    return history.timesBorrowed === 1
      ? ''
      : `You have borrowed this ${history.timesBorrowed} times, the last time on ${formatDate(history.lastBorrowedAt)}.`
  }
  const returned = formatDate(history.lastReturnedAt)
  return history.timesBorrowed === 1
    ? `You borrowed this before and returned it on ${returned}.`
    : `You have borrowed this ${history.timesBorrowed} times, most recently returning it on ${returned}.`
}
