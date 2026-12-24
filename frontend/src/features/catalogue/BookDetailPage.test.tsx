import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '../../api/types'
import { ProtectedRoute } from '../../auth/RouteGuards'
import { tokenStore } from '../../auth/tokenStore'
import { makeBook, makeLoan, makeReservation } from '../../test/fixtures'
import { json, makeToken, makeUser, mockApi, page, problem, renderApp } from '../../test/utils'
import BookDetailPage from './BookDetailPage'

function renderDetail(role: Role, routes: Parameters<typeof mockApi>[0]) {
  tokenStore.set(makeToken())
  const api = mockApi({
    'GET /users/me': json(makeUser(role)),
    'GET /books/10/shelf-locations': json([]),
    'GET /books/10/next-return': json({ dueAt: null, copiesOnLoan: 0, overdue: false }),
    'GET /books/10/my-history': json({ timesBorrowed: 0, lastBorrowedAt: null, lastReturnedAt: null }),
    ...routes,
  })
  renderApp(
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route path="/catalogue/:id" element={<BookDetailPage />} />
        <Route path="/student/reservations" element={<p>reservations page</p>} />
        <Route path="/student/borrowings" element={<p>borrowings page</p>} />
      </Route>
    </Routes>,
    { route: '/catalogue/10' },
  )
  return api
}

describe('BookDetailPage', () => {
  beforeEach(() => tokenStore.clear())
  afterEach(() => {
    tokenStore.clear()
    vi.unstubAllGlobals()
  })

  it('shows the book details and availability', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ pendingReservations: 2 })),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByRole('heading', { name: 'Clean Code' })).toBeInTheDocument()
    expect(screen.getByText('Robert C. Martin')).toBeInTheDocument()
    expect(screen.getByText('9780132350884')).toBeInTheDocument()
    expect(screen.getByText('2 of 3 available')).toBeInTheDocument()
    expect(screen.getByText('2 students are waiting for this book.')).toBeInTheDocument()
  })

  it('lets a student reserve a copy that is on the shelf and says it is being held', async () => {
    const api = renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
      'POST /reservations': json(makeReservation({ status: 'READY', readyUntil: '2030-03-04T09:00:00Z', copyBarcode: 'CB-0001', queuePosition: null }), 201),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Reserve a copy' }))

    expect(await screen.findByText(/A copy is being held for you until/)).toBeInTheDocument()
    expect(api.callsTo('POST', '/reservations')[0].body).toEqual({ bookId: 10 })
  })

  it('offers to join the queue when every copy is out, and reports the position', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ availableCopies: 0, pendingReservations: 1 })),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
      'POST /reservations': json(makeReservation({ queuePosition: 2 }), 201),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Join the queue' }))

    expect(await screen.findByText('You joined the queue at position 2.')).toBeInTheDocument()
  })

  it('shows the server reason when a reservation is refused', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
      'POST /reservations': problem(422, 'Rule violated', 'You already have this book on loan.'),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Reserve a copy' }))

    expect(await screen.findByText('You already have this book on loan.')).toBeInTheDocument()
  })

  it('replaces the button with the reservation the student already has', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ availableCopies: 0 })),
      'GET /reservations/mine': json(page([makeReservation({ queuePosition: 3 })])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByText('You are number 3 in the queue.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reserve|Join/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Manage my reservations' })).toBeInTheDocument()
  })

  it('tells a student their held copy is ready to collect', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([makeReservation({ status: 'READY', readyUntil: '2030-03-04T09:00:00Z', copyBarcode: 'CB-0001' })])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByText(/Your copy is ready to collect from the desk until/)).toBeInTheDocument()
  })

  it('ignores reservations that are finished or for other books', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([makeReservation({ status: 'CANCELLED' }), makeReservation({ id: 51, bookId: 99 })])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByRole('button', { name: 'Reserve a copy' })).toBeInTheDocument()
  })

  it('does not offer reserving when the title has no copies', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ totalCopies: 0, availableCopies: 0 })),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByText('There are no copies to reserve yet.')).toBeInTheDocument()
  })

  it.each(['LIBRARIAN', 'ADMIN'] as const)('does not offer reserving to a %s, and does not ask for their reservations', async (role) => {
    const api = renderDetail(role, { 'GET /books/10': json(makeBook()) })

    await screen.findByRole('heading', { name: 'Clean Code' })

    expect(screen.queryByRole('button', { name: /Reserve|Join/ })).not.toBeInTheDocument()
    expect(api.callsTo('GET', '/reservations/mine')).toHaveLength(0)
  })

  it('shows an on-loan notice and hides the reserve button when the student already has a copy', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([makeLoan({ bookId: 10, status: 'ACTIVE' })])),
    })

    expect(await screen.findByText('You already have a copy on loan.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View my borrowings' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reserve|Join/ })).not.toBeInTheDocument()
  })

  it('ignores loans for other books when deciding whether to show the on-loan notice', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([makeLoan({ bookId: 99, status: 'ACTIVE' })])),
    })

    expect(await screen.findByRole('button', { name: 'Reserve a copy' })).toBeInTheDocument()
    expect(screen.queryByText('You already have a copy on loan.')).not.toBeInTheDocument()
  })

  it('links the author name to the catalogue search for that author', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    const authorLink = await screen.findByRole('link', { name: 'Robert C. Martin' })
    expect(authorLink).toHaveAttribute('href', '/catalogue?q=Robert%20C.%20Martin')
  })

  it('shows the author link for non-student roles too', async () => {
    renderDetail('LIBRARIAN', { 'GET /books/10': json(makeBook()) })

    const authorLink = await screen.findByRole('link', { name: 'Robert C. Martin' })
    expect(authorLink).toHaveAttribute('href', '/catalogue?q=Robert%20C.%20Martin')
  })

  it('tells a reader which shelf to walk to when copies are on the shelf', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ availableCopies: 3 })),
      'GET /books/10/shelf-locations': json([
        { shelfLocation: 'A-12', availableCopies: 2 },
        { shelfLocation: 'B-03', availableCopies: 1 },
      ]),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByText('On the shelf at A-12 (2 copies) and B-03.')).toBeInTheDocument()
  })

  it('sends a reader to the desk when the available copies have no recorded shelf mark', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /books/10/shelf-locations': json([]),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByText('A copy is on the shelf; ask at the desk where to find it.')).toBeInTheDocument()
  })

  it('does not ask where copies are when every copy is out', async () => {
    const api = renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ availableCopies: 0 })),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    await screen.findByRole('button', { name: 'Join the queue' })

    expect(api.callsTo('GET', '/books/10/shelf-locations')).toHaveLength(0)
    expect(screen.queryByText(/On the shelf at/)).not.toBeInTheDocument()
  })

  it('shows the shelf location to staff as well', async () => {
    renderDetail('LIBRARIAN', {
      'GET /books/10': json(makeBook()),
      'GET /books/10/shelf-locations': json([{ shelfLocation: 'C-07', availableCopies: 1 }]),
    })

    expect(await screen.findByText('On the shelf at C-07.')).toBeInTheDocument()
  })

  it('tells a reader when the first copy is due back while every copy is out', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ availableCopies: 0 })),
      'GET /books/10/next-return': json({ dueAt: '2030-03-04T09:00:00Z', copiesOnLoan: 3, overdue: false }),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByText(/The first of 3 copies out is due back on/)).toBeInTheDocument()
  })

  it('promises no date when the copy due back first is already overdue', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ availableCopies: 0 })),
      'GET /books/10/next-return': json({ dueAt: '2020-01-01T09:00:00Z', copiesOnLoan: 1, overdue: true }),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    expect(
      await screen.findByText('The copy that is out is overdue, so it could come back any day.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/due back on/)).not.toBeInTheDocument()
  })

  it('does not ask when a copy is coming back while one is on the shelf', async () => {
    const api = renderDetail('STUDENT', {
      'GET /books/10': json(makeBook({ availableCopies: 2 })),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    await screen.findByRole('button', { name: 'Reserve a copy' })

    expect(api.callsTo('GET', '/books/10/next-return')).toHaveLength(0)
  })

  it('reminds a student that they have read this title before', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /books/10/my-history': json({
        timesBorrowed: 1,
        lastBorrowedAt: '2026-03-02T10:00:00Z',
        lastReturnedAt: '2026-03-16T10:00:00Z',
      }),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByText(/You borrowed this before and returned it on/)).toBeInTheDocument()
  })

  it('counts repeat loans of the same title', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /books/10/my-history': json({
        timesBorrowed: 4,
        lastBorrowedAt: '2026-03-02T10:00:00Z',
        lastReturnedAt: '2026-03-16T10:00:00Z',
      }),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    expect(await screen.findByText(/You have borrowed this 4 times, most recently returning it on/)).toBeInTheDocument()
  })

  it('says nothing about past reading when the student has never borrowed the title', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    await screen.findByRole('button', { name: 'Reserve a copy' })

    expect(screen.queryByText(/You borrowed this before/)).not.toBeInTheDocument()
    expect(screen.queryByText(/You have borrowed this/)).not.toBeInTheDocument()
  })

  it.each(['LIBRARIAN', 'ADMIN'] as const)('does not ask for a reading history for a %s', async (role) => {
    const api = renderDetail(role, { 'GET /books/10': json(makeBook()) })

    await screen.findByRole('heading', { name: 'Clean Code' })

    expect(api.callsTo('GET', '/books/10/my-history')).toHaveLength(0)
  })

  it('copies the ISBN to the clipboard when the copy button is clicked', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined), readText: vi.fn().mockResolvedValue('9780132350884') } })
    renderDetail('STUDENT', {
      'GET /books/10': json(makeBook()),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    await screen.findByRole('button', { name: 'Copy ISBN 9780132350884' })
    await user.click(screen.getByRole('button', { name: 'Copy ISBN 9780132350884' }))

    expect(await navigator.clipboard.readText()).toBe('9780132350884')
  })

  it('shows a clear error when the book does not exist', async () => {
    renderDetail('STUDENT', {
      'GET /books/10': problem(404, 'Not found', 'Book not found.'),
      'GET /reservations/mine': json(page([])),
      'GET /loans/mine': json(page([])),
    })

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Book not found.'))
  })
})
