import type { Book, BorrowingAllowance, Category, Copy, Fine, Loan, Reservation, Seat, SeatBooking } from '../api/types'

/** Realistic API objects with sensible defaults; each test overrides only what it is about. */

export const computing: Category = { id: 1, name: 'Computing', description: null }
export const history: Category = { id: 2, name: 'History', description: null }

export function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 10,
    isbn: '9780132350884',
    title: 'Clean Code',
    author: 'Robert C. Martin',
    publisher: 'Prentice Hall',
    publicationYear: 2008,
    description: 'A handbook of agile software craftsmanship.',
    category: computing,
    totalCopies: 3,
    availableCopies: 2,
    pendingReservations: 0,
    ...overrides,
  }
}

export function makeCopy(overrides: Partial<Copy> = {}): Copy {
  return { id: 100, bookId: 10, barcode: 'CB-0001', status: 'AVAILABLE', shelfLocation: 'A1', holder: null, ...overrides }
}

export function makeReservation(overrides: Partial<Reservation> = {}): Reservation {
  return {
    id: 50,
    bookId: 10,
    bookTitle: 'Clean Code',
    userId: 1,
    userName: 'Test student',
    status: 'PENDING',
    reservedAt: '2030-03-01T09:00:00Z',
    readyUntil: null,
    copyBarcode: null,
    queuePosition: 1,
    expectedAvailableAt: null,
    ...overrides,
  }
}

export function makeLoan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: 70,
    bookId: 10,
    bookTitle: 'Clean Code',
    copyBarcode: 'CB-0001',
    userId: 1,
    userName: 'Test student',
    userEmail: 'test.student@example.com',
    borrowedAt: '2030-03-01T09:00:00Z',
    dueAt: '2030-03-15T09:00:00Z',
    returnedAt: null,
    renewalCount: 0,
    renewalsLeft: 2,
    status: 'ACTIVE',
    fineAmount: null,
    accruedFine: null,
    accruedFineCapped: null,
    ...overrides,
  }
}

/**
 * A student who may borrow: nothing out, no overdue book and no fines. The derived fields follow from the
 * ones a test sets, the way the server derives them, so a test only has to say `{ onLoan: 5 }`.
 */
export function makeAllowance(overrides: Partial<BorrowingAllowance> = {}): BorrowingAllowance {
  const onLoan = overrides.onLoan ?? 0
  const maxLoans = overrides.maxLoans ?? 5
  const unpaidFines = overrides.unpaidFines ?? 0
  const finesBlockedAbove = overrides.finesBlockedAbove ?? 5
  const hasOverdueBook = overrides.hasOverdueBook ?? false
  const atLoanLimit = onLoan >= maxLoans
  const blockedByFines = unpaidFines > finesBlockedAbove
  return {
    onLoan,
    maxLoans,
    remaining: Math.max(0, maxLoans - onLoan),
    atLoanLimit,
    hasOverdueBook,
    unpaidFines,
    finesBlockedAbove,
    blockedByFines,
    canBorrow: !atLoanLimit && !hasOverdueBook && !blockedByFines,
    ...overrides,
  }
}

export function makeFine(overrides: Partial<Fine> = {}): Fine {
  return {
    id: 80,
    loanId: 70,
    bookTitle: 'Clean Code',
    userId: 1,
    userName: 'Test student',
    amount: 1.5,
    status: 'UNPAID',
    assessedAt: '2030-03-20T09:00:00Z',
    paidAt: null,
    ...overrides,
  }
}

export function makeSeat(overrides: Partial<Seat> = {}): Seat {
  return { id: 5, label: 'Q-01', zone: 'Quiet', hasPower: true, status: 'ACTIVE', available: null, ...overrides }
}

export function makeSeatBooking(overrides: Partial<SeatBooking> = {}): SeatBooking {
  return {
    id: 90,
    seatId: 5,
    seatLabel: 'Q-01',
    zone: 'Quiet',
    userId: 1,
    userName: 'Test student',
    startsAt: '2030-03-05T10:00:00Z',
    endsAt: '2030-03-05T12:00:00Z',
    status: 'BOOKED',
    ...overrides,
  }
}
