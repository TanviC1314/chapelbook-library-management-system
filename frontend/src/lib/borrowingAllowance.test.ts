import { describe, expect, it } from 'vitest'
import { makeAllowance } from '../test/fixtures'
import { describeAllowance } from './borrowingAllowance'

describe('describeAllowance', () => {
  it('states what is out and gives no reason when the student may borrow', () => {
    const notice = describeAllowance(makeAllowance({ onLoan: 2 }))

    expect(notice.tone).toBe('plain')
    expect(notice.summary).toBe('You have 2 books on loan, out of 5.')
    expect(notice.reason).toBe('')
  })

  it('counts one book in the singular and none in the plural', () => {
    expect(describeAllowance(makeAllowance({ onLoan: 1 })).summary).toBe('You have 1 book on loan, out of 5.')
    expect(describeAllowance(makeAllowance({ onLoan: 0 })).summary).toBe('You have 0 books on loan, out of 5.')
  })

  it('warns and gives the one reason that applies', () => {
    const notice = describeAllowance(makeAllowance({ onLoan: 1, hasOverdueBook: true }))

    expect(notice.tone).toBe('warning')
    expect(notice.reason).toBe('You cannot borrow another book right now: an overdue book has to be returned first.')
  })

  it('joins two reasons with "and", and three with a comma and "and"', () => {
    // The loan-limit reason has a comma of its own, so these check the separator between reasons.
    const two = describeAllowance(makeAllowance({ onLoan: 5, hasOverdueBook: true }))
    expect(two.reason).toMatch(/take another out and an overdue book has to be returned first\.$/)

    const three = describeAllowance(makeAllowance({ onLoan: 5, hasOverdueBook: true, unpaidFines: 9 }))
    expect(three.reason).toMatch(/take another out, an overdue book has to be returned first and unpaid fines/)
  })

  it('keeps the summary even while the student is blocked', () => {
    // A blocked student still needs to know where they stand, not only that they are stuck.
    expect(describeAllowance(makeAllowance({ onLoan: 5 })).summary).toBe('You have 5 books on loan, out of 5.')
  })
})
