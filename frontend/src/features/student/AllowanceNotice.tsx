import { useQuery } from '@tanstack/react-query'
import { loansApi } from '../../api/circulation'
import { describeAllowance } from '../../lib/borrowingAllowance'

const TONE = {
  plain: 'bg-slate-50 text-slate-700',
  warning: 'bg-amber-50 text-amber-800',
} as const

/**
 * "Can I borrow another book?", answered before the student walks to the desk. The verdict comes from the
 * server, which applies exactly the rules the desk applies when a book is issued, so the page never works
 * it out from the loans it happens to have on screen.
 *
 * It is a supplement to the borrowings list rather than the point of the page, so while it is loading, and
 * if the request fails, it shows nothing at all instead of pushing an error at a student who came to read
 * their loans.
 */
export function AllowanceNotice() {
  const allowance = useQuery({ queryKey: ['my-allowance'], queryFn: () => loansApi.allowance() })
  if (!allowance.data) return null

  const notice = describeAllowance(allowance.data)
  return (
    <p role="status" className={`mb-4 rounded-lg px-3 py-2 text-sm ${TONE[notice.tone]}`}>
      {notice.summary}
      {notice.reason ? ` ${notice.reason}` : ''}
    </p>
  )
}
