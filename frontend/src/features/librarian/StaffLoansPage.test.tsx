import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '../../auth/tokenStore'
import { makeLoan } from '../../test/fixtures'
import { json, makeToken, makeUser, mockApi, page, problem, renderApp } from '../../test/utils'
import { formatMoney } from '../../lib/format'
import StaffLoansPage from './StaffLoansPage'

/** The real createElement, kept before any test spies on it, so a spy never ends up calling itself. */
const nativeCreateElement = document.createElement.bind(document)

function renderPage(routes: Parameters<typeof mockApi>[0] = {}) {
  tokenStore.set(makeToken())
  const api = mockApi({ 'GET /users/me': json(makeUser('LIBRARIAN')), ...routes })
  renderApp(
    <Routes>
      <Route path="/librarian/loans" element={<StaffLoansPage />} />
    </Routes>,
    { route: '/librarian/loans' },
  )
  return api
}

/** The app's own money formatting, escaped for use inside a regular expression, so any locale passes. */
const money = (amount: number) => formatMoney(amount).replace(/\s+/g, ' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const lastQuery = (api: ReturnType<typeof mockApi>) =>
  new URL(String(api.fetchMock.mock.calls.at(-1)![0]), 'http://x').searchParams

describe('StaffLoansPage', () => {
  beforeEach(() => tokenStore.clear())
  afterEach(() => {
    tokenStore.clear()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(URL, 'createObjectURL')
    Reflect.deleteProperty(URL, 'revokeObjectURL')
    vi.restoreAllMocks()
  })

  it('shows the fine an overdue loan has run up so far, and notes when it is capped', async () => {
    renderPage({
      'GET /loans': json(
        page([
          makeLoan({ id: 1, bookTitle: 'Clean Code', status: 'OVERDUE', accruedFine: 2.5, accruedFineCapped: false }),
          makeLoan({ id: 2, bookTitle: 'Sapiens', status: 'OVERDUE', accruedFine: 10, accruedFineCapped: true }),
        ]),
      ),
    })

    expect(await screen.findByText(new RegExp(`Late fine so far ${money(2.5)}`))).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`Late fine so far ${money(10)} \\(at the per-loan cap\\)`))).toBeInTheDocument()
  })

  it('shows no fine line for a loan that is not overdue', async () => {
    renderPage({ 'GET /loans': json(page([makeLoan({ id: 1, status: 'ACTIVE' })])) })

    expect(await screen.findByText('Clean Code')).toBeInTheDocument()
    expect(screen.queryByText(/Late fine so far/)).not.toBeInTheDocument()
  })

  it('shows active loans by default with book title, student, barcode and due date', async () => {
    renderPage({
      'GET /loans': json(
        page([
          makeLoan({ id: 1, bookTitle: 'Clean Code', userName: 'Ann', copyBarcode: 'CB-01', dueAt: '2030-03-15T09:00:00Z', status: 'ACTIVE' }),
        ]),
      ),
    })

    expect(await screen.findByText('Clean Code')).toBeInTheDocument()
    expect(screen.getByText(/Ann · copy CB-01/)).toBeInTheDocument()
  })

  it('sends scope=ACTIVE by default', async () => {
    const api = renderPage({ 'GET /loans': json(page([])) })
    await screen.findByText('No active loans')

    const loansCall = api.fetchMock.mock.calls.find((c) => String(c[0]).includes('/loans'))
    const url = new URL(String(loansCall![0]), 'http://x')
    expect(url.searchParams.get('scope')).toBe('ACTIVE')
  })

  it('switches to scope=OVERDUE when the "Overdue only" chip is clicked', async () => {
    const api = renderPage({ 'GET /loans': json(page([])) })
    await screen.findByText('No active loans')

    await userEvent.click(screen.getByTestId('overdue-chip'))

    await vi.waitFor(() => {
      const loansCalls = api.fetchMock.mock.calls.filter((c) => String(c[0]).includes('/loans'))
      const url = new URL(String(loansCalls.at(-1)![0]), 'http://x')
      expect(url.searchParams.get('scope')).toBe('OVERDUE')
    })
  })

  it('shows the overdue empty state when nothing is overdue', async () => {
    renderPage({ 'GET /loans': json(page([])) })
    await screen.findByText('No active loans')

    await userEvent.click(screen.getByTestId('overdue-chip'))

    expect(await screen.findByText('No overdue loans')).toBeInTheDocument()
  })

  it('shows the OVERDUE status badge for overdue loans', async () => {
    renderPage({
      'GET /loans': json(page([makeLoan({ status: 'OVERDUE', dueAt: '2030-01-01T09:00:00Z' })])),
    })

    expect(await screen.findByText('Overdue')).toBeInTheDocument()
  })

  it('searches loans after a pause in typing, from page one', async () => {
    const api = renderPage({ 'GET /loans': json(page([makeLoan({ bookTitle: 'Clean Code' })])) })
    await screen.findByText('Clean Code')

    await userEvent.type(screen.getByLabelText('Search'), 'ann')

    await vi.waitFor(() => expect(lastQuery(api).get('search')).toBe('ann'))
    expect(lastQuery(api).get('page')).toBe('0')
    expect(lastQuery(api).get('scope')).toBe('ACTIVE')
  })

  it('keeps the search when the "Overdue only" chip is clicked', async () => {
    const api = renderPage({ 'GET /loans': json(page([makeLoan({ bookTitle: 'Clean Code' })])) })
    await screen.findByText('Clean Code')

    await userEvent.type(screen.getByLabelText('Search'), 'CB-01')
    await vi.waitFor(() => expect(lastQuery(api).get('search')).toBe('CB-01'))

    await userEvent.click(screen.getByTestId('overdue-chip'))

    await vi.waitFor(() => {
      expect(lastQuery(api).get('scope')).toBe('OVERDUE')
      expect(lastQuery(api).get('search')).toBe('CB-01')
    })
  })

  it('shows a search-specific empty state when no loan matches', async () => {
    renderPage({ 'GET /loans': json(page([])) })
    await screen.findByText('No active loans')

    await userEvent.type(screen.getByLabelText('Search'), 'nobody')

    expect(await screen.findByText('No loans match this search')).toBeInTheDocument()
  })

  it('has empty and error states', async () => {
    let calls = 0
    renderPage({ 'GET /loans': () => (++calls === 1 ? problem(500, 'Server error', 'Could not load loans.') : json(page([]))) })

    expect(await screen.findByText('Could not load loans.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('No active loans')).toBeInTheDocument()
  })

  // ------------------------------------------- the overdue chasing list

  /**
   * Captures the download the page hands the browser, so a test can read the CSV it built. Only the
   * first anchor is swapped — the page's own links still render — and the real URL constructor is left
   * alone, because the export itself asks the API for more pages.
   */
  function captureDownload() {
    const createObjectURL = vi.fn(() => 'blob:mock-url')
    const revokeObjectURL = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true, writable: true })
    const link = { click: vi.fn(), href: '', download: '' }
    let taken = false
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'a' && !taken) {
        taken = true
        return link as unknown as HTMLElement
      }
      return nativeCreateElement(tagName)
    })
    return { createObjectURL, revokeObjectURL, link }
  }

  it('offers the chasing list only while the overdue filter is on', async () => {
    renderPage({ 'GET /loans': json(page([makeLoan({ bookTitle: 'Clean Code' })])) })
    await screen.findByText('Clean Code')

    expect(screen.queryByRole('button', { name: /chasing list/i })).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('overdue-chip'))

    expect(await screen.findByRole('button', { name: /chasing list/i })).toBeInTheDocument()
  })

  it('downloads every overdue loan, not just the page on screen, with the borrower email', async () => {
    const api = renderPage({
      'GET /loans': (url) =>
        json(
          page(
            [
              makeLoan({
                id: Number(url.searchParams.get('page')) + 1,
                userName: 'Ann Patel',
                userEmail: 'ann@example.com',
                bookTitle: 'Clean Code',
                copyBarcode: `CB-0${Number(url.searchParams.get('page')) + 1}`,
                status: 'OVERDUE',
                accruedFine: 1.5,
              }),
            ],
            { totalElements: 2, totalPages: 2, page: Number(url.searchParams.get('page')) },
          ),
        ),
    })
    await userEvent.click(screen.getByTestId('overdue-chip'))
    const button = await screen.findByRole('button', { name: /chasing list/i })
    const { createObjectURL, revokeObjectURL, link } = captureDownload()

    await userEvent.click(button)

    await vi.waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce())
    const [blob] = createObjectURL.mock.calls[0] as unknown as [Blob]
    const csv = await blob.text()
    expect(csv.split('\r\n')[0]).toBe('Student,Email,Book,Barcode,Due date,Days late,Fine so far')
    // both pages of the listing are in the file, so the chase list is complete
    expect(csv).toContain('ann@example.com,Clean Code,CB-01')
    expect(csv).toContain('ann@example.com,Clean Code,CB-02')
    expect(link.download).toMatch(/^chapelbook-overdue-\d{4}-\d{2}-\d{2}\.csv$/)
    expect(link.click).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
    // the export asks for overdue loans only, a full page at a time
    const exportCalls = api.fetchMock.mock.calls
      .map((c) => new URL(String(c[0]), 'http://x').searchParams)
      .filter((q) => q.get('size') === '100')
    expect(exportCalls).toHaveLength(2)
    expect(exportCalls.every((q) => q.get('scope') === 'OVERDUE')).toBe(true)
  })

  it('keeps the current search in the exported chasing list', async () => {
    const api = renderPage({ 'GET /loans': json(page([makeLoan({ status: 'OVERDUE' })])) })
    await userEvent.click(screen.getByTestId('overdue-chip'))
    await userEvent.type(screen.getByLabelText('Search'), 'ann')
    await vi.waitFor(() => expect(lastQuery(api).get('search')).toBe('ann'))
    captureDownload()

    await userEvent.click(await screen.findByRole('button', { name: /chasing list/i }))

    await vi.waitFor(() => {
      const exportCall = api.fetchMock.mock.calls
        .map((c) => new URL(String(c[0]), 'http://x').searchParams)
        .findLast((q) => q.get('size') === '100')
      expect(exportCall?.get('search')).toBe('ann')
    })
  })

  it('says so and keeps the list on screen when the export fails', async () => {
    renderPage({
      'GET /loans': (url) =>
        url.searchParams.get('size') === '100'
          ? problem(500, 'Server error', 'Something went wrong on our side.')
          : json(page([makeLoan({ bookTitle: 'Clean Code', status: 'OVERDUE' })])),
    })
    await userEvent.click(screen.getByTestId('overdue-chip'))
    await screen.findByText('Clean Code')

    await userEvent.click(await screen.findByRole('button', { name: /chasing list/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The chasing list could not be downloaded.')
    expect(screen.getByText('Clean Code')).toBeInTheDocument()
  })

  it('shows the borrower email as a mailto link on an overdue loan only', async () => {
    renderPage({
      'GET /loans': json(
        page([
          makeLoan({ id: 1, bookTitle: 'Clean Code', userEmail: 'ann@example.com', status: 'OVERDUE' }),
          makeLoan({ id: 2, bookTitle: 'Sapiens', userEmail: 'bob@example.com', status: 'ACTIVE' }),
        ]),
      ),
    })

    expect(await screen.findByRole('link', { name: 'ann@example.com' })).toHaveAttribute('href', 'mailto:ann@example.com')
    expect(screen.queryByText('bob@example.com')).not.toBeInTheDocument()
  })

  it('pressing "/" focuses the search input', async () => {
    const user = userEvent.setup()
    renderPage({ 'GET /loans': json(page([makeLoan()])) })
    await screen.findByText('Clean Code')

    await user.keyboard('/')

    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveFocus()
  })

  it('shows a copy-email button on overdue loan rows', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined), readText: vi.fn().mockResolvedValue('test.student@example.com') },
    })
    renderPage({
      'GET /loans': json(page([makeLoan({ status: 'OVERDUE', userEmail: 'test.student@example.com' })])),
    })

    await screen.findByRole('button', { name: 'Copy email test.student@example.com' })
    await user.click(screen.getByRole('button', { name: 'Copy email test.student@example.com' }))

    expect(await navigator.clipboard.readText()).toBe('test.student@example.com')
  })

  it('shows a copy-barcode button on every loan row', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined), readText: vi.fn().mockResolvedValue('BC-99') },
    })
    renderPage({
      'GET /loans': json(page([makeLoan({ copyBarcode: 'BC-99' })])),
    })

    await screen.findByRole('button', { name: 'Copy barcode BC-99' })
    await user.click(screen.getByRole('button', { name: 'Copy barcode BC-99' }))

    expect(await navigator.clipboard.readText()).toBe('BC-99')
  })
})
