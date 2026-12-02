import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { statisticsApi } from '../../api/admin'
import { loansApi, reservationsApi } from '../../api/circulation'
import { useCurrentUser } from '../../auth/AuthContext'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader } from '../../components/ui/PageHeader'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { describeDue, formatDate } from '../../lib/format'
import { OverviewCards } from '../dashboard/OverviewCards'

const fresh = { staleTime: 0 }

/** The librarian's home: what needs doing at the desk today. */
export default function LibrarianDashboard() {
  const user = useCurrentUser()
  const overview = useQuery({ queryKey: ['dashboard', 'overview'], queryFn: statisticsApi.overview, ...fresh })
  const overdue = useQuery({
    queryKey: ['dashboard', 'overdue'],
    queryFn: () => loansApi.list({ scope: 'OVERDUE', size: 8 }),
    ...fresh,
  })
  const readyReservations = useQuery({
    queryKey: ['dashboard', 'ready-reservations'],
    queryFn: () => reservationsApi.list({ status: 'READY', size: 8 }),
    ...fresh,
  })
  const o = overview.data

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.fullName}`}
        subtitle="What needs doing at the desk."
        actions={
          <Link to="/librarian/desk">
            <Button>Issue or return a book</Button>
          </Link>
        }
      />

      {overview.isError ? (
        <Card className="mb-6">
          <ErrorState error={overview.error} onRetry={() => overview.refetch()} />
        </Card>
      ) : (
        <div className="mb-6">
          {overview.isPending || !o ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading figures">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
          ) : (
            <OverviewCards overview={o} />
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Overdue books">
          {overdue.isPending ? (
            <Skeleton className="h-24" />
          ) : overdue.isError ? (
            <ErrorState error={overdue.error} onRetry={() => overdue.refetch()} />
          ) : overdue.data.content.length === 0 ? (
            <p className="text-sm text-slate-500">No books are overdue.</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {overdue.data.content.map((loan) => (
                  <li key={loan.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{loan.bookTitle}</p>
                      <p className="text-sm text-slate-500">
                        {loan.userName} · copy {loan.copyBarcode} · was due {formatDate(loan.dueAt)}
                      </p>
                    </div>
                    <span className="text-sm font-medium text-red-700">{describeDue(loan.dueAt)}</span>
                  </li>
                ))}
              </ul>
              {overdue.data.totalElements > overdue.data.content.length && (
                <p className="mt-3 text-sm text-slate-500">
                  Showing the {overdue.data.content.length} longest overdue of {overdue.data.totalElements}.
                </p>
              )}
            </>
          )}
        </Card>

        <Card title="Ready to collect">
          {readyReservations.isPending ? (
            <Skeleton className="h-24" />
          ) : readyReservations.isError ? (
            <ErrorState error={readyReservations.error} onRetry={() => readyReservations.refetch()} />
          ) : readyReservations.data.content.length === 0 ? (
            <p className="text-sm text-slate-500">No reservations are waiting for collection.</p>
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {readyReservations.data.content.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{r.bookTitle}</p>
                      <p className="text-sm text-slate-500">
                        {r.userName} · copy {r.copyBarcode}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm text-slate-500">until {formatDate(r.readyUntil!)}</span>
                  </li>
                ))}
              </ul>
              {readyReservations.data.totalElements > readyReservations.data.content.length && (
                <p className="mt-3 text-sm text-slate-500">
                  Showing {readyReservations.data.content.length} of {readyReservations.data.totalElements} ready.
                </p>
              )}
            </>
          )}
        </Card>
      </div>
    </>
  )
}
