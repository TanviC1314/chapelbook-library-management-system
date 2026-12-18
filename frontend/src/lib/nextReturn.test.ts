import { describe, expect, it } from 'vitest'
import { describeNextReturn } from './nextReturn'
import { formatDate } from './format'

const dueAt = '2027-01-05T12:00:00Z'

describe('describeNextReturn', () => {
  it('says nothing while the answer is still loading', () => {
    expect(describeNextReturn(undefined)).toBe('')
  })

  it('says nothing when no copy is out', () => {
    expect(describeNextReturn({ dueAt: null, copiesOnLoan: 0, overdue: false })).toBe('')
  })

  it('says nothing when a copy is out but its due date is unknown', () => {
    expect(describeNextReturn({ dueAt: null, copiesOnLoan: 2, overdue: false })).toBe('')
  })

  it('names the due date of the only copy', () => {
    expect(describeNextReturn({ dueAt, copiesOnLoan: 1, overdue: false })).toBe(
      `The copy that is out is due back on ${formatDate(dueAt)}.`,
    )
  })

  it('names how many copies are out when several are', () => {
    expect(describeNextReturn({ dueAt, copiesOnLoan: 3, overdue: false })).toBe(
      `The first of 3 copies out is due back on ${formatDate(dueAt)}.`,
    )
  })

  it('does not promise a date once the soonest copy is overdue', () => {
    expect(describeNextReturn({ dueAt, copiesOnLoan: 1, overdue: true })).toBe(
      'The copy that is out is overdue, so it could come back any day.',
    )
    expect(describeNextReturn({ dueAt, copiesOnLoan: 4, overdue: true })).toBe(
      'The copy due back first is overdue, so one could come back any day.',
    )
  })
})
