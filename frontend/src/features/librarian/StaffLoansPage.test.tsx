import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '../../auth/tokenStore'
import { makeLoan } from '../../test/fixtures'
import { json, makeToken, makeUser, mockApi, page, problem, renderApp } from '../../test/utils'
import StaffLoansPage from './StaffLoansPage'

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

describe('StaffLoansPage', () => {
  beforeEach(() => tokenStore.clear())
  afterEach(() => {
    tokenStore.clear()
    vi.unstubAllGlobals()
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
    expect(screen.getByText(/Ann · copy CB-01 · due/)).toBeInTheDocument()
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

  it('has empty and error states', async () => {
    let calls = 0
    renderPage({ 'GET /loans': () => (++calls === 1 ? problem(500, 'Server error', 'Could not load loans.') : json(page([]))) })

    expect(await screen.findByText('Could not load loans.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('No active loans')).toBeInTheDocument()
  })
})
