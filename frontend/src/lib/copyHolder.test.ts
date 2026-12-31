import { describe, expect, it } from 'vitest'
import type { Copy, CopyHolder, CopyStatus } from '../api/types'
import { describeHolder } from './copyHolder'
import { formatDate } from './format'

const NOW = Date.parse('2030-03-05T12:00:00Z')

function holder(overrides: Partial<CopyHolder> = {}): CopyHolder {
  return {
    kind: 'LOAN',
    userId: 7,
    userName: 'Ada Lovelace',
    userEmail: 'ada@example.com',
    since: '2030-02-19T10:00:00Z',
    until: '2030-03-08T10:00:00Z',
    overdue: false,
    ...overrides,
  }
}

function copy(status: CopyStatus, holderValue: CopyHolder | null): Copy {
  return { id: 1, bookId: 10, barcode: 'CB-0001', status, shelfLocation: 'A1', holder: holderValue }
}

describe('describeHolder', () => {
  it('says nothing about a copy nobody has', () => {
    expect(describeHolder(copy('AVAILABLE', null), NOW)).toBeNull()
  })

  it('names a loan with its due date and how long is left', () => {
    const line = describeHolder(copy('ON_LOAN', holder()), NOW)

    expect(line).toEqual({
      lead: 'On loan to',
      detail: `due ${formatDate('2030-03-08T10:00:00Z')} · due in 3 days`,
      late: false,
    })
  })

  it('marks a late loan so the row can be shown in red', () => {
    const line = describeHolder(copy('ON_LOAN', holder({ until: '2030-03-03T10:00:00Z', overdue: true })), NOW)

    expect(line?.late).toBe(true)
    expect(line?.detail).toContain('2 days overdue')
  })

  it('names the student a held copy is waiting for and the collection deadline', () => {
    const line = describeHolder(
      copy('HELD', holder({ kind: 'HOLD', until: '2030-03-07T10:00:00Z' })),
      NOW,
    )

    expect(line).toEqual({
      lead: 'Held for',
      detail: `to collect by ${formatDate('2030-03-07T10:00:00Z')}`,
      late: false,
    })
  })

  it('ignores a holder that disagrees with the copy status', () => {
    expect(describeHolder(copy('AVAILABLE', holder()), NOW)).toBeNull()
    expect(describeHolder(copy('LOST', holder()), NOW)).toBeNull()
    expect(describeHolder(copy('ON_LOAN', holder({ kind: 'HOLD' })), NOW)).toBeNull()
    expect(describeHolder(copy('HELD', holder({ kind: 'LOAN' })), NOW)).toBeNull()
  })

  it('says nothing when a copy is out but the loan behind it is missing', () => {
    expect(describeHolder(copy('ON_LOAN', null), NOW)).toBeNull()
  })
})
