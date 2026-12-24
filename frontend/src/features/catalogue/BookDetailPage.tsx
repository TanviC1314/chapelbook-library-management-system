import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { catalogueApi } from '../../api/catalogue'
import { loansApi, reservationsApi } from '../../api/circulation'
import { describeError } from '../../api/client'
import type { Reservation } from '../../api/types'
import { useCurrentUser } from '../../auth/AuthContext'
import { AvailabilityPill } from '../../components/ui/AvailabilityPill'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { CopyButton } from '../../components/ui/CopyButton'
import { PageHeader } from '../../components/ui/PageHeader'
import { ErrorState, Skeleton } from '../../components/ui/States'
import { useToast } from '../../components/ui/Toast'
import { formatDate } from '../../lib/format'
import { describeNextReturn } from '../../lib/nextReturn'
import { describeReadingHistory } from '../../lib/readingHistory'
import { describeShelfLocations } from '../../lib/shelfLocations'
import { RelatedBooks } from './RelatedBooks'

export default function BookDetailPage() {
  const { id } = useParams()
  const bookId = Number(id)
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const isStudent = user.role === 'STUDENT'

  const book = useQuery({ queryKey: ['book', bookId], queryFn: () => catalogueApi.getBook(bookId), enabled: Number.isFinite(bookId) })

  // Does this student already have a live reservation for the title?
  const mine = useQuery({
    queryKey: ['my-reservations', 'active'],
    queryFn: () => reservationsApi.mine({ size: 100 }),
    enabled: isStudent,
  })
  const existing: Reservation | undefined = mine.data?.content.find(
    (r) => r.bookId === bookId && (r.status === 'PENDING' || r.status === 'READY'),
  )

  // Does this student already have a copy on loan?
  const myLoans = useQuery({
    queryKey: ['my-loans', 'active'],
    queryFn: () => loansApi.mine({ activeOnly: true, size: 100 }),
    enabled: isStudent,
  })
  const hasOnLoan: boolean = !!myLoans.data?.content.some((l) => l.bookId === bookId)

  // Where the copies that are on the shelf can be found. Only worth asking when something is on the shelf.
  const shelf = useQuery({
    queryKey: ['book', bookId, 'shelf-locations'],
    queryFn: () => catalogueApi.shelfLocations(bookId),
    enabled: Number.isFinite(bookId) && (book.data?.availableCopies ?? 0) > 0,
  })

  // When every copy is out, when the first one is due back. Only asked when there is a wait to describe.
  const nextReturn = useQuery({
    queryKey: ['book', bookId, 'next-return'],
    queryFn: () => catalogueApi.nextReturn(bookId),
    enabled: Number.isFinite(bookId) && book.data?.availableCopies === 0 && (book.data?.totalCopies ?? 0) > 0,
  })

  // Has this student had the title before? Their own loans only, so nothing of another reader's is shown.
  const history = useQuery({
    queryKey: ['book', bookId, 'my-history'],
    queryFn: () => catalogueApi.myReadingHistory(bookId),
    enabled: isStudent && Number.isFinite(bookId),
  })

  const reserve = useMutation({
    mutationFn: () => reservationsApi.reserve(bookId),
    onSuccess: (reservation) => {
      toast.success(
        reservation.status === 'READY'
          ? `Reserved. A copy is being held for you until ${formatDate(reservation.readyUntil!)}.`
          : `You joined the queue at position ${reservation.queuePosition}.`,
      )
      void queryClient.invalidateQueries({ queryKey: ['my-reservations'] })
      void queryClient.invalidateQueries({ queryKey: ['book', bookId] })
      void queryClient.invalidateQueries({ queryKey: ['books'] })
    },
    onError: (error) => toast.error(describeError(error)),
  })

  if (book.isPending) return <Skeleton className="h-64" />
  if (book.isError) {
    return (
      <Card>
        <ErrorState error={book.error} onRetry={() => book.refetch()} />
      </Card>
    )
  }

  const b = book.data
  const canTakeNow = b.availableCopies > 0
  const shelfText = describeShelfLocations(shelf.data ?? [])
  const nextReturnText = describeNextReturn(nextReturn.data)
  const historyText = describeReadingHistory(history.data)

  return (
    <>
      <Link to="/catalogue" className="mb-4 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to the catalogue
      </Link>
      <PageHeader
        title={b.title}
        subtitle={
          <Link to={`/catalogue?q=${encodeURIComponent(b.author)}`} className="text-brand-700 hover:underline">
            {b.author}
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="About this book" className="lg:col-span-2">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Detail label="Category" value={b.category.name} />
            <Detail label="Published" value={b.publicationYear ? String(b.publicationYear) : null} />
            <Detail label="Publisher" value={b.publisher} />
            {b.isbn ? (
              <div>
                <dt className="text-slate-500">ISBN</dt>
                <dd className="flex items-center gap-1 font-medium text-slate-900">
                  {b.isbn}
                  <CopyButton value={b.isbn} label={`Copy ISBN ${b.isbn}`} />
                </dd>
              </div>
            ) : (
              <Detail label="ISBN" value={null} />
            )}
          </dl>
          {b.description && <p className="mt-4 text-sm leading-relaxed text-slate-700">{b.description}</p>}
        </Card>

        <Card title="Availability">
          <AvailabilityPill book={b} />
          <p className="mt-2 text-sm text-slate-500">
            {b.pendingReservations > 0
              ? `${b.pendingReservations} ${b.pendingReservations === 1 ? 'student is' : 'students are'} waiting for this book.`
              : 'Nobody is waiting for this book.'}
          </p>

          {canTakeNow && shelf.data && (
            <p className="mt-2 text-sm text-slate-600">
              {shelfText !== '' ? `On the shelf at ${shelfText}.` : 'A copy is on the shelf; ask at the desk where to find it.'}
            </p>
          )}

          {!canTakeNow && nextReturnText !== '' && <p className="mt-2 text-sm text-slate-600">{nextReturnText}</p>}

          {isStudent && historyText !== '' && (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{historyText}</p>
          )}

          {isStudent && (
            <div className="mt-5">
              {existing?.status === 'READY' ? (
                <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  Your copy is ready to collect from the desk until {formatDate(existing.readyUntil!)}.
                </p>
              ) : existing?.status === 'PENDING' ? (
                <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  You are number {existing.queuePosition} in the queue.
                </p>
              ) : hasOnLoan ? (
                <p role="status" className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">
                  You already have a copy on loan.{' '}
                  <Link to="/student/borrowings" className="font-medium underline">
                    View my borrowings
                  </Link>
                </p>
              ) : b.totalCopies === 0 ? (
                <p className="text-sm text-slate-500">There are no copies to reserve yet.</p>
              ) : (
                <Button className="w-full" loading={reserve.isPending} onClick={() => reserve.mutate()}>
                  {canTakeNow ? 'Reserve a copy' : 'Join the queue'}
                </Button>
              )}
              {existing && (
                <Link to="/student/reservations" className="mt-3 block text-sm font-medium text-brand-700 hover:underline">
                  Manage my reservations
                </Link>
              )}
            </div>
          )}
        </Card>
      </div>

      <RelatedBooks book={b} />
    </>
  )
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{value ?? '—'}</dd>
    </div>
  )
}
