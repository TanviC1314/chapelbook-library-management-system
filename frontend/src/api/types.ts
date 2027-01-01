// Shapes of the backend's JSON. They mirror the response records in the Spring Boot API one to one.
// Instants arrive as ISO-8601 strings in UTC and money as plain numbers with two decimal places.

export type Role = 'STUDENT' | 'LIBRARIAN' | 'ADMIN'

export interface User {
  id: number
  email: string
  fullName: string
  role: Role
  studentNumber: string | null
  active: boolean
}

export interface AuthResponse {
  accessToken: string
  tokenType: string
  expiresInSeconds: number
  user: User
}

export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface Category {
  id: number
  name: string
  description: string | null
}

export interface Book {
  id: number
  isbn: string | null
  title: string
  author: string
  publisher: string | null
  publicationYear: number | null
  description: string | null
  category: Category
  totalCopies: number
  availableCopies: number
  pendingReservations: number
}

export type CopyStatus = 'AVAILABLE' | 'ON_LOAN' | 'HELD' | 'LOST' | 'WITHDRAWN'

/**
 * Who a copy is with, on the staff copies list. `LOAN` means a student has it out, `HOLD` that it is on the
 * hold shelf waiting to be collected. `since` is when that started and `until` the deadline it runs to (the
 * due date, or the end of the collection window). Only staff ever read a copy, so this names no student a
 * caller could not already see on the loans page.
 */
export interface CopyHolder {
  kind: 'LOAN' | 'HOLD'
  userId: number
  userName: string
  userEmail: string
  since: string
  until: string
  /** Only ever true for a loan that is already past its due date. */
  overdue: boolean
}

export interface Copy {
  id: number
  bookId: number
  barcode: string
  status: CopyStatus
  shelfLocation: string | null
  /** The student the copy is with; null whenever nobody has it. */
  holder: CopyHolder | null
}

export interface ShelfLocation {
  shelfLocation: string
  availableCopies: number
}

export interface NextReturn {
  /** The soonest due date among the copies on loan; null when nothing is out. */
  dueAt: string | null
  copiesOnLoan: number
  overdue: boolean
}

export interface ReadingHistory {
  /** How many times the signed-in reader has borrowed this title, returned loans included. */
  timesBorrowed: number
  /** When they last borrowed it; null when they never have. */
  lastBorrowedAt: string | null
  /** When they returned that loan; null while it is still out, or when they never borrowed it. */
  lastReturnedAt: string | null
}

export type ReservationStatus = 'PENDING' | 'READY' | 'FULFILLED' | 'CANCELLED' | 'EXPIRED'

export interface Reservation {
  id: number
  bookId: number
  bookTitle: string
  userId: number
  userName: string
  status: ReservationStatus
  reservedAt: string
  readyUntil: string | null
  copyBarcode: string | null
  queuePosition: number | null
  /**
   * When the copy coming to this student is due back: the due date of the queue-position-th copy that is
   * out on loan. Only set while PENDING, and null when fewer copies are out than students waiting ahead.
   */
  expectedAvailableAt: string | null
}

export type LoanStatus = 'ACTIVE' | 'OVERDUE' | 'RETURNED'

export interface Loan {
  id: number
  bookId: number
  bookTitle: string
  copyBarcode: string
  userId: number
  userName: string
  /** The borrower's email address. Only the borrower and staff can read a loan, so this is never someone else's. */
  userEmail: string
  borrowedAt: string
  dueAt: string
  returnedAt: string | null
  renewalCount: number
  renewalsLeft: number | null
  status: LoanStatus
  fineAmount: number | null
  /** What a still-overdue loan would be fined if the book came back now. Null unless the loan is out and late. */
  accruedFine: number | null
  /** True once accruedFine has reached the per-loan cap, so it will not grow any further. */
  accruedFineCapped: boolean | null
}

export type FineStatus = 'UNPAID' | 'PAID' | 'WAIVED'

export interface Fine {
  id: number
  loanId: number
  bookTitle: string
  userId: number
  userName: string
  amount: number
  status: FineStatus
  assessedAt: string
  paidAt: string | null
}

/** Whether the signed-in student may take another book out, and what is in the way if they may not. */
export interface BorrowingAllowance {
  /** Books the student has out at the moment. */
  onLoan: number
  /** Books one student may have out at once. */
  maxLoans: number
  /** Free slots under that limit, never negative. */
  remaining: number
  atLoanLimit: boolean
  hasOverdueBook: boolean
  unpaidFines: number
  finesBlockedAbove: number
  blockedByFines: boolean
  /** True when none of the three rules stands in the way. */
  canBorrow: boolean
}

export interface FineBalance {
  unpaid: number
  borrowingBlockedAbove: number
  blocked: boolean
}

export type SeatStatus = 'ACTIVE' | 'OUT_OF_SERVICE'

export interface Seat {
  id: number
  label: string
  zone: string
  hasPower: boolean
  status: SeatStatus
  /** Only present when the request asked about a time window. */
  available: boolean | null
}

export type SeatBookingStatus = 'BOOKED' | 'CANCELLED'

export interface SeatBooking {
  id: number
  seatId: number
  seatLabel: string
  zone: string
  userId: number
  userName: string
  startsAt: string
  endsAt: string
  status: SeatBookingStatus
}

export interface Overview {
  generatedAt: string
  users: { students: number; librarians: number; admins: number; deactivated: number }
  catalogue: {
    titles: number
    categories: number
    copiesInCirculation: number
    copiesAvailable: number
    copiesOnLoan: number
    copiesHeld: number
    copiesLost: number
    copiesWithdrawn: number
  }
  circulation: { activeLoans: number; overdueLoans: number; issuedToday: number; returnedToday: number }
  reservations: { pending: number; ready: number }
  fines: { unpaidCount: number; unpaidTotal: number }
  seats: { inService: number; outOfService: number; bookedNow: number; upcomingBookings: number; bookingsStartingToday: number }
}

export interface CirculationStats {
  from: string
  to: string
  totals: {
    loansIssued: number
    loansReturned: number
    returnedLate: number
    distinctBorrowers: number
    finesRaised: number
    finesAmount: number
  }
  daily: { date: string; loansIssued: number; loansReturned: number; finesRaised: number; finesAmount: number }[]
  topBooks: { bookId: number; title: string; author: string; loans: number }[]
  byCategory: { categoryId: number; category: string; loans: number }[]
}

export interface SeatStats {
  from: string
  to: string
  totals: { bookings: number; cancelled: number; bookedHours: number; distinctStudents: number; seatsInService: number }
  daily: { date: string; bookings: number; bookedHours: number }[]
  byZone: { zone: string; seatsInService: number; bookings: number; bookedHours: number; averageHoursPerSeatPerDay: number }[]
  peakHours: { hour: number; bookings: number }[]
}
