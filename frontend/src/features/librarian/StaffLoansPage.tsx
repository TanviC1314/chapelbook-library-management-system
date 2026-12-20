import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { loansApi } from '../../api/circulation'
import { Card } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { Pagination } from '../../components/ui/Pagination'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { formatDate, formatMoney } from '../../lib/format'

const PAGE_SIZE = 15

/** All current loans so staff can see who has what out and spot overdue items at a glance. */
export default function StaffLoansPage() {
  const [params, setParams] = useSearchParams()
  const overdueOnly = params.get('overdueOnly') === 'true'
  const page = Math.max(Number(params.get('page') ?? 0) || 0, 0)

  function setFilter(next: { overdueOnly?: boolean; page?: number }) {
    const p = new URLSearchParams()
    const willBeOverdue = next.overdueOnly ?? overdueOnly
    if (willBeOverdue) p.set('overdueOnly', 'true')
    const nextPage = next.page ?? 0
    if (nextPage > 0) p.set('page', String(nextPage))
    setParams(p, { replace: true })
  }

  const loans = useQuery({
    queryKey: ['staff-loans', { overdueOnly, page }],
    queryFn: () => loansApi.list({ scope: overdueOnly ? 'OVERDUE' : 'ACTIVE', page, size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader title="Current loans" subtitle="Books out on loan — filter to overdue to chase up missing copies." />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter({ overdueOnly: false })}
          aria-pressed={!overdueOnly}
          className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset transition ${
            !overdueOnly
              ? 'bg-brand-700 text-white ring-brand-700'
              : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
          }`}
        >
          All active
        </button>
        <button
          type="button"
          onClick={() => setFilter({ overdueOnly: true })}
          aria-pressed={overdueOnly}
          data-testid="overdue-chip"
          className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset transition ${
            overdueOnly
              ? 'bg-red-600 text-white ring-red-600'
              : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
          }`}
        >
          Overdue only
        </button>
      </div>

      <Card className="p-0 [&>div]:p-0">
        {loans.isPending ? (
          <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading loans">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : loans.isError ? (
          <ErrorState error={loans.error} onRetry={() => loans.refetch()} />
        ) : loans.data.content.length === 0 ? (
          <EmptyState
            title={overdueOnly ? 'No overdue loans' : 'No active loans'}
            message={overdueOnly ? 'Nothing is overdue right now.' : 'No books are currently out on loan.'}
          />
        ) : (
          <>
            <ul className={`divide-y divide-slate-100 ${loans.isPlaceholderData ? 'opacity-60' : ''}`}>
              {loans.data.content.map((loan) => (
                <li key={loan.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{loan.bookTitle}</p>
                    <p className="text-sm text-slate-600">
                      {loan.userName} · copy {loan.copyBarcode} · due {formatDate(loan.dueAt)}
                    </p>
                    {loan.accruedFine != null && (
                      <p className="text-sm text-red-700">
                        Late fine so far {formatMoney(loan.accruedFine)}
                        {loan.accruedFineCapped ? ' (at the per-loan cap)' : ''}, charged on return.
                      </p>
                    )}
                  </div>
                  <StatusBadge status={loan.status} />
                </li>
              ))}
            </ul>
            <Pagination
              page={loans.data.page}
              totalPages={loans.data.totalPages}
              totalElements={loans.data.totalElements}
              noun="loan"
              onPageChange={(next) => setFilter({ page: next })}
            />
          </>
        )}
      </Card>
    </>
  )
}
