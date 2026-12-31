import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { loansApi } from '../../api/circulation'
import type { Loan } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { CopyButton } from '../../components/ui/CopyButton'
import { TextField } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/PageHeader'
import { Pagination } from '../../components/ui/Pagination'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { formatDate, formatMoney } from '../../lib/format'
import { downloadOverdueCsv } from '../../lib/overdueCsv'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { useFocusShortcut } from '../../lib/useFocusShortcut'

const PAGE_SIZE = 15
// The export is the whole chasing list, not the page on screen, so it walks the listing a page at a time.
const EXPORT_PAGE_SIZE = 100
const EXPORT_MAX_PAGES = 20

/**
 * Every overdue loan the current search matches, read straight from the API rather than from what is
 * on screen, so the exported list is the whole chase list and not just the first fifteen rows.
 */
async function fetchAllOverdue(search: string): Promise<Loan[]> {
  const all: Loan[] = []
  for (let page = 0; page < EXPORT_MAX_PAGES; page += 1) {
    const result = await loansApi.list({
      scope: 'OVERDUE',
      search: search || undefined,
      page,
      size: EXPORT_PAGE_SIZE,
    })
    all.push(...result.content)
    if (page >= result.totalPages - 1) break
  }
  return all
}

/** All current loans so staff can see who has what out and spot overdue items at a glance. */
export default function StaffLoansPage() {
  const [params, setParams] = useSearchParams()
  const overdueOnly = params.get('overdueOnly') === 'true'
  const page = Math.max(Number(params.get('page') ?? 0) || 0, 0)
  const search = params.get('q') ?? ''

  const [searchText, setSearchText] = useState(search)
  const debouncedSearch = useDebouncedValue(searchText, 300)
  const searchRef = useRef<HTMLInputElement>(null)
  useFocusShortcut(searchRef, '/')
  const [exporting, setExporting] = useState(false)
  const [exportFailed, setExportFailed] = useState(false)

  function setFilter(next: { overdueOnly?: boolean; page?: number; q?: string }) {
    const p = new URLSearchParams()
    const willBeOverdue = next.overdueOnly ?? overdueOnly
    if (willBeOverdue) p.set('overdueOnly', 'true')
    const term = (next.q ?? search).trim()
    if (term) p.set('q', term)
    const nextPage = next.page ?? 0
    if (nextPage > 0) p.set('page', String(nextPage))
    setParams(p, { replace: true })
  }

  // Write the typed search into the address once the person pauses typing, back on page one.
  useEffect(() => {
    const trimmed = debouncedSearch.trim()
    if (trimmed !== search) setFilter({ q: trimmed })
    // setFilter() is recreated every render; only a change in the debounced text should trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch])

  async function exportOverdue() {
    setExporting(true)
    setExportFailed(false)
    try {
      downloadOverdueCsv(await fetchAllOverdue(search))
    } catch {
      setExportFailed(true)
    } finally {
      setExporting(false)
    }
  }

  const loans = useQuery({
    queryKey: ['staff-loans', { overdueOnly, search, page }],
    queryFn: () =>
      loansApi.list({ scope: overdueOnly ? 'OVERDUE' : 'ACTIVE', search: search || undefined, page, size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader
        title="Current loans"
        subtitle="Books out on loan — search for a student, a title or a barcode, or filter to overdue to chase up missing copies."
      />

      <Card className="mb-4">
        <div className="max-w-sm">
          <TextField
            id="loan-search"
            label="Search"
            type="search"
            placeholder="Student, title or barcode"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            ref={searchRef}
          />
        </div>
      </Card>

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
        {overdueOnly && (
          <Button variant="secondary" onClick={exportOverdue} loading={exporting} className="ml-auto">
            {!exporting && <Download className="h-4 w-4" aria-hidden="true" />}
            {exporting ? 'Preparing…' : 'Download chasing list (CSV)'}
          </Button>
        )}
      </div>

      {exportFailed && (
        <p className="mb-4 text-sm text-red-700" role="alert">
          The chasing list could not be downloaded. Please try again.
        </p>
      )}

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
            title={
              search
                ? overdueOnly
                  ? 'No overdue loans match this search'
                  : 'No loans match this search'
                : overdueOnly
                  ? 'No overdue loans'
                  : 'No active loans'
            }
            message={
              search
                ? 'Check the spelling, or clear the search.'
                : overdueOnly
                  ? 'Nothing is overdue right now.'
                  : 'No books are currently out on loan.'
            }
          />
        ) : (
          <>
            <ul className={`divide-y divide-slate-100 ${loans.isPlaceholderData ? 'opacity-60' : ''}`}>
              {loans.data.content.map((loan) => (
                <li key={loan.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{loan.bookTitle}</p>
                    <p className="flex flex-wrap items-center gap-1 text-sm text-slate-600">
                      {loan.userName} · copy {loan.copyBarcode}
                      <CopyButton value={loan.copyBarcode} label={`Copy barcode ${loan.copyBarcode}`} />
                      · due {formatDate(loan.dueAt)}
                    </p>
                    {loan.status === 'OVERDUE' && (
                      <p className="flex flex-wrap items-center gap-1 text-sm text-slate-600">
                        <a href={`mailto:${loan.userEmail}`} className="text-brand-700 hover:underline">
                          {loan.userEmail}
                        </a>
                        <CopyButton value={loan.userEmail} label={`Copy email ${loan.userEmail}`} />
                      </p>
                    )}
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
