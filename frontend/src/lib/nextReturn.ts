import type { NextReturn } from '../api/types'
import { formatDate } from './format'

/**
 * One sentence about when a title whose copies are all out can be expected back.
 * Empty when nothing is out, or when the due date is unknown, so the card stays quiet
 * rather than making a promise the library cannot keep.
 */
export function describeNextReturn(next: NextReturn | undefined): string {
  if (!next || next.copiesOnLoan === 0 || next.dueAt === null) return ''
  if (next.overdue) {
    return next.copiesOnLoan === 1
      ? 'The copy that is out is overdue, so it could come back any day.'
      : 'The copy due back first is overdue, so one could come back any day.'
  }
  const date = formatDate(next.dueAt)
  return next.copiesOnLoan === 1
    ? `The copy that is out is due back on ${date}.`
    : `The first of ${next.copiesOnLoan} copies out is due back on ${date}.`
}
