import type { BorrowingAllowance } from '../api/types'
import { count, formatMoney } from './format'

/** What the allowance notice should look like: a plain count, or an amber warning when something is in the way. */
export type AllowanceTone = 'plain' | 'warning'

export interface AllowanceNotice {
  tone: AllowanceTone
  /** What the student has out now, always shown. */
  summary: string
  /** Why they cannot borrow another book, or '' when they can. */
  reason: string
}

/**
 * Turns the allowance into the two sentences the page shows. The reason names every rule standing in the
 * way, not just the first, so a student who is both at the limit and fined is not surprised twice.
 */
export function describeAllowance(allowance: BorrowingAllowance): AllowanceNotice {
  const summary = `You have ${count(allowance.onLoan, 'book')} on loan, out of ${allowance.maxLoans}.`
  if (allowance.canBorrow) {
    return { tone: 'plain', summary, reason: '' }
  }

  const reasons: string[] = []
  if (allowance.atLoanLimit) {
    reasons.push('you have reached the limit, so a book has to go back before you can take another out')
  }
  if (allowance.hasOverdueBook) {
    reasons.push('an overdue book has to be returned first')
  }
  if (allowance.blockedByFines) {
    reasons.push(
      `unpaid fines of ${formatMoney(allowance.unpaidFines)} are above the ${formatMoney(
        allowance.finesBlockedAbove,
      )} limit and have to be paid at the desk`,
    )
  }
  return { tone: 'warning', summary, reason: `You cannot borrow another book right now: ${join(reasons)}.` }
}

/** "a", "a and b", "a, b and c". */
function join(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}
