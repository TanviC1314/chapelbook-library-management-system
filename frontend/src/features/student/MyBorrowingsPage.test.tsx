import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '../../auth/tokenStore'
import { makeAllowance, makeLoan } from '../../test/fixtures'
import { json, makeToken, makeUser, mockApi, page, problem, renderApp } from '../../test/utils'
import { formatMoney } from '../../lib/format'
import MyBorrowingsPage from './MyBorrowingsPage'

function renderPage(routes: Parameters<typeof mockApi>[0], route = '/student/borrowings') {
  tokenStore.set(makeToken())
  const api = mockApi({
    'GET /users/me': json(makeUser('STUDENT')),
    'GET /loans/mine/allowance': json(makeAllowance()),
    ...routes,
  })
  renderApp(
    <Routes>
      <Route path="/student/borrowings" element={<MyBorrowingsPage />} />
    </Routes>,
    { route },
  )
  return api
}

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

/** The URL of the loans *list* call. The allowance endpoint shares its prefix, so the path is matched exactly. */
function listCall(api: ReturnType<typeof mockApi>): URL {
  const call = api.fetchMock.mock.calls.find(
    (c) => new URL(String(c[0]), 'http://localhost').pathname === '/api/v1/loans/mine',
  )
  if (!call) throw new Error('the page never asked for the loans list')
  return new URL(String(call[0]), 'http://localhost')
}

/** The app's own money formatting, as a regular expression, so the assertions hold in any locale. */
const money = (amount: number) => new RegExp(formatMoney(amount).replace(/\s+/g, ' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

describe('MyBorrowingsPage', () => {
  beforeEach(() => tokenStore.clear())
  afterEach(() => {
    tokenStore.clear()
    vi.unstubAllGlobals()
  })

  it('shows books on loan by default with how long is left', async () => {
    const api = renderPage({ 'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])) })

    expect(await screen.findByText('Clean Code')).toBeInTheDocument()
    expect(screen.getByText(/due in 5 days/)).toBeInTheDocument()
    expect(screen.getByText('On loan')).toBeInTheDocument()
    expect(listCall(api).searchParams.get('activeOnly')).toBe('true')
  })

  it('shows a book due within two days in amber, and one with more time in the normal colour', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ id: 1, dueAt: inDays(1) }), makeLoan({ id: 2, bookTitle: 'Sapiens', dueAt: inDays(9) })])),
    })

    expect(await screen.findByText(/due tomorrow/)).toHaveClass('text-amber-700')
    expect(screen.getByText(/due in 9 days/)).toHaveClass('text-slate-600')
  })

  it('warns about an overdue book in red, explains what to do, and offers no renewal', async () => {
    renderPage({ 'GET /loans/mine': json(page([makeLoan({ status: 'OVERDUE', dueAt: inDays(-3) })])) })

    expect(await screen.findByText(/3 days overdue/)).toHaveClass('text-red-700')
    expect(screen.getByText(/Please return this book to the desk/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Renew/ })).not.toBeInTheDocument()
  })

  it('switches to the full history, which includes returned books and their fines', async () => {
    const api = renderPage({
      'GET /loans/mine': (url) =>
        url.searchParams.get('activeOnly') === 'true'
          ? json(page([]))
          : json(page([makeLoan({ status: 'RETURNED', returnedAt: '2030-03-10T09:00:00Z', fineAmount: 0.75 })])),
    })
    expect(await screen.findByText('You have no books on loan')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'All borrowings' }))

    expect(await screen.findByText(/Returned on/)).toBeInTheDocument()
    expect(screen.getByText(/Fine .*0[.,]75/)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'All borrowings' })).toHaveAttribute('aria-selected', 'true')
    const last = new URL(String(api.fetchMock.mock.calls.at(-1)![0]), 'http://x')
    expect(last.searchParams.get('activeOnly')).toBe('false')
  })

  it('renews a loan and shows the new due date', async () => {
    let renewed = false
    const api = renderPage({
      'GET /loans/mine': () => json(page([makeLoan({ dueAt: inDays(renewed ? 19 : 5), renewalCount: renewed ? 1 : 0 })])),
      'POST /loans/70/renew': () => {
        renewed = true
        return json(makeLoan({ dueAt: inDays(19), renewalCount: 1 }))
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Renew Clean Code' }))

    expect(await screen.findByText(/Renewed\. The new due date is/)).toBeInTheDocument()
    expect(await screen.findByText(/due in 19 days/)).toBeInTheDocument()
    expect(screen.getByText(/renewed 1 time/)).toBeInTheDocument()
    expect(api.callsTo('POST', '/loans/70/renew')).toHaveLength(1)
  })

  it('shows the librarys reason when a renewal is refused', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])),
      'POST /loans/70/renew': problem(422, 'Rule violated', 'Another student is waiting for this book, so it cannot be renewed.'),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Renew Clean Code' }))

    expect(await screen.findByText('Another student is waiting for this book, so it cannot be renewed.')).toBeInTheDocument()
  })

  it('has an empty state that points to the catalogue', async () => {
    renderPage({ 'GET /loans/mine': json(page([])) })

    expect(await screen.findByText('You have no books on loan')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse the catalogue' })).toHaveAttribute('href', '/catalogue')
  })

  it('shows an error with a retry', async () => {
    let calls = 0
    renderPage({ 'GET /loans/mine': () => (++calls === 1 ? problem(500, 'Server error', 'Something went wrong on our side.') : json(page([makeLoan({ dueAt: inDays(5) })]))) })

    expect(await screen.findByText('Something went wrong on our side.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() => expect(screen.getByText('Clean Code')).toBeInTheDocument())
  })

  it('downloads the due date of an active loan as a calendar file', async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:due')
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL: vi.fn() }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderPage({ 'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])) })

    await userEvent.click(await screen.findByRole('button', { name: 'Add due date of Clean Code to calendar' }))

    expect(createObjectURL.mock.calls[0][0].type).toBe('text/calendar;charset=utf-8')
    expect(click).toHaveBeenCalledOnce()
    click.mockRestore()
  })

  it('shows "Renew all eligible" when two or more active loans can be renewed', async () => {
    renderPage({
      'GET /loans/mine': json(
        page([
          makeLoan({ id: 70, bookTitle: 'Clean Code', renewalsLeft: 2, dueAt: inDays(5) }),
          makeLoan({ id: 71, bookTitle: 'Pragmatic Programmer', renewalsLeft: 1, dueAt: inDays(3) }),
        ]),
      ),
    })

    expect(await screen.findByRole('button', { name: 'Renew all eligible' })).toBeInTheDocument()
  })

  it('renews all eligible loans with one click and shows a summary toast', async () => {
    let renewed70 = false
    let renewed71 = false
    renderPage({
      'GET /loans/mine': json(
        page([
          makeLoan({ id: 70, bookTitle: 'Clean Code', renewalsLeft: 2, dueAt: inDays(5) }),
          makeLoan({ id: 71, bookTitle: 'Pragmatic Programmer', renewalsLeft: 1, dueAt: inDays(3) }),
        ]),
      ),
      'POST /loans/70/renew': () => {
        renewed70 = true
        return json(makeLoan({ id: 70, dueAt: inDays(19) }))
      },
      'POST /loans/71/renew': () => {
        renewed71 = true
        return json(makeLoan({ id: 71, bookTitle: 'Pragmatic Programmer', dueAt: inDays(19) }))
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Renew all eligible' }))

    expect(await screen.findByText('Renewed 2 books.')).toBeInTheDocument()
    expect(renewed70).toBe(true)
    expect(renewed71).toBe(true)
  })

  it('shows a partial success message when some renewals are refused', async () => {
    renderPage({
      'GET /loans/mine': json(
        page([
          makeLoan({ id: 70, bookTitle: 'Clean Code', renewalsLeft: 2, dueAt: inDays(5) }),
          makeLoan({ id: 71, bookTitle: 'Pragmatic Programmer', renewalsLeft: 1, dueAt: inDays(3) }),
        ]),
      ),
      'POST /loans/70/renew': json(makeLoan({ id: 70, dueAt: inDays(19) })),
      'POST /loans/71/renew': problem(422, 'Cannot renew', 'Another student is waiting for this book.'),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Renew all eligible' }))

    expect(await screen.findByText('1 renewed, 1 could not be renewed.')).toBeInTheDocument()
  })

  it('does not show "Renew all eligible" when fewer than two loans can be renewed', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ id: 70, renewalsLeft: 2, dueAt: inDays(5) })])),
    })

    expect(await screen.findByText('Clean Code')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Renew all eligible' })).not.toBeInTheDocument()
  })

  it('tells an overdue borrower what the delay has cost so far and that it is still growing', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ status: 'OVERDUE', dueAt: inDays(-4), accruedFine: 1, accruedFineCapped: false })])),
    })

    const notice = await screen.findByText(/late fine so far/i)
    expect(notice).toHaveTextContent(money(1))
    expect(notice).toHaveTextContent('grows for each further day')
    expect(notice).toHaveTextContent('charged when you return the book')
    expect(notice).toHaveClass('text-red-700')
  })

  it('stops promising growth once the accrued fine has reached the per-loan cap', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ status: 'OVERDUE', dueAt: inDays(-90), accruedFine: 10, accruedFineCapped: true })])),
    })

    const notice = await screen.findByText(/late fine so far/i)
    expect(notice).toHaveTextContent(money(10))
    expect(notice).toHaveTextContent('most one loan can be fined')
    expect(notice).not.toHaveTextContent('grows for each further day')
  })

  it('falls back to the plain overdue warning when no accrued fine is given', async () => {
    renderPage({ 'GET /loans/mine': json(page([makeLoan({ status: 'OVERDUE', dueAt: inDays(-3), accruedFine: null })])) })

    expect(await screen.findByText(/A fine is charged for each day it is late/)).toBeInTheDocument()
    expect(screen.queryByText(/late fine so far/i)).not.toBeInTheDocument()
  })

  it('shows no fine notice on a loan that is still on time', async () => {
    renderPage({ 'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])) })

    expect(await screen.findByText('Clean Code')).toBeInTheDocument()
    expect(screen.queryByText(/late fine so far/i)).not.toBeInTheDocument()
  })

  it('offers no calendar file for an overdue loan', async () => {
    renderPage({ 'GET /loans/mine': json(page([makeLoan({ status: 'OVERDUE', dueAt: inDays(-3) })])) })

    expect(await screen.findByText('Clean Code')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /to calendar/ })).not.toBeInTheDocument()
  })

  it('shows renewals left in the Renew button when renewals remain', async () => {
    renderPage({ 'GET /loans/mine': json(page([makeLoan({ renewalsLeft: 2, dueAt: inDays(5) })])) })

    const btn = await screen.findByRole('button', { name: 'Renew Clean Code' })
    expect(btn).toHaveTextContent('Renew (2 left)')
    expect(btn).not.toBeDisabled()
  })

  it('disables the Renew button when no renewals remain', async () => {
    renderPage({ 'GET /loans/mine': json(page([makeLoan({ renewalsLeft: 0, dueAt: inDays(5) })])) })

    const btn = await screen.findByRole('button', { name: 'Renew Clean Code' })
    expect(btn).toBeDisabled()
    expect(btn).toHaveTextContent('Renew')
  })
})

describe('MyBorrowingsPage borrowing allowance', () => {
  beforeEach(() => tokenStore.clear())
  afterEach(() => {
    tokenStore.clear()
    vi.unstubAllGlobals()
  })

  it('says how many books are out and how many more may be taken', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])),
      'GET /loans/mine/allowance': json(makeAllowance({ onLoan: 2 })),
    })

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent('You have 2 books on loan, out of 5.')
    expect(notice).not.toHaveTextContent('cannot borrow')
    expect(notice).toHaveClass('text-slate-700')
  })

  it('counts a single book in the singular', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])),
      'GET /loans/mine/allowance': json(makeAllowance({ onLoan: 1 })),
    })

    expect(await screen.findByRole('status')).toHaveTextContent('You have 1 book on loan, out of 5.')
  })

  it('warns in amber when the loan limit is reached, and says a book has to go back', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])),
      'GET /loans/mine/allowance': json(makeAllowance({ onLoan: 5 })),
    })

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent('You cannot borrow another book right now')
    expect(notice).toHaveTextContent(/a book has to go back/)
    expect(notice).toHaveClass('text-amber-800')
  })

  it('names an overdue book as the reason even when slots are free', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ status: 'OVERDUE', dueAt: inDays(-3) })])),
      'GET /loans/mine/allowance': json(makeAllowance({ onLoan: 1, hasOverdueBook: true })),
    })

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent('You have 1 book on loan, out of 5.')
    expect(notice).toHaveTextContent(/an overdue book has to be returned first/)
  })

  it('names unpaid fines with the amount owed and the limit', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])),
      'GET /loans/mine/allowance': json(makeAllowance({ unpaidFines: 7.5 })),
    })

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent(money(7.5))
    expect(notice).toHaveTextContent(money(5))
    expect(notice).toHaveTextContent(/paid at the desk/)
  })

  it('names every rule in the way, not just the first', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ status: 'OVERDUE', dueAt: inDays(-3) })])),
      'GET /loans/mine/allowance': json(makeAllowance({ onLoan: 5, hasOverdueBook: true, unpaidFines: 9 })),
    })

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent(/reached the limit/)
    expect(notice).toHaveTextContent(/an overdue book has to be returned first/)
    expect(notice).toHaveTextContent(/unpaid fines/)
  })

  it('shows nothing rather than an error when the verdict cannot be fetched', async () => {
    renderPage({
      'GET /loans/mine': json(page([makeLoan({ dueAt: inDays(5) })])),
      'GET /loans/mine/allowance': problem(500, 'Server error', 'Something broke'),
    })

    expect(await screen.findByText('Clean Code')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
  })
})
