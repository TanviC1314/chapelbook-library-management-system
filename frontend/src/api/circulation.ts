import { request } from './client'
import type {
  BorrowingAllowance,
  Fine,
  FineBalance,
  FineStatus,
  Loan,
  PageResponse,
  Reservation,
  ReservationStatus,
} from './types'

export interface Paging {
  page?: number
  size?: number
}

export type LoanScope = 'ALL' | 'ACTIVE' | 'OVERDUE'

export const reservationsApi = {
  reserve: (bookId: number) => request<Reservation>('/reservations', { method: 'POST', body: { bookId } }),
  mine: (paging: Paging = {}) => request<PageResponse<Reservation>>('/reservations/mine', { query: { ...paging } }),
  list: (filter: { status?: ReservationStatus } & Paging = {}) =>
    request<PageResponse<Reservation>>('/reservations', { query: { ...filter } }),
  cancel: (id: number) => request<Reservation>(`/reservations/${id}`, { method: 'DELETE' }),
}

export const loansApi = {
  issue: (input: { userId: number; copyBarcode: string }) => request<Loan>('/loans', { method: 'POST', body: input }),
  returnCopy: (copyBarcode: string) => request<Loan>('/loans/return', { method: 'POST', body: { copyBarcode } }),
  renew: (id: number) => request<Loan>(`/loans/${id}/renew`, { method: 'POST' }),
  mine: (filter: { activeOnly?: boolean } & Paging = {}) => request<PageResponse<Loan>>('/loans/mine', { query: { ...filter } }),
  /** Staff only. `search` matches the student's name, the book's title or the copy barcode. */
  list: (filter: { userId?: number; scope?: LoanScope; search?: string } & Paging = {}) =>
    request<PageResponse<Loan>>('/loans', { query: { ...filter } }),
  /** Students only: whether they may take another book out right now. */
  allowance: () => request<BorrowingAllowance>('/loans/mine/allowance'),
}

export const finesApi = {
  mine: (filter: { status?: FineStatus } & Paging = {}) => request<PageResponse<Fine>>('/fines/mine', { query: { ...filter } }),
  balance: () => request<FineBalance>('/fines/mine/balance'),
  /** Staff only: what a named student owes, for the desk. */
  balanceOf: (userId: number) => request<FineBalance>('/fines/balance', { query: { userId } }),
  list: (filter: { userId?: number; status?: FineStatus; search?: string } & Paging = {}) =>
    request<PageResponse<Fine>>('/fines', { query: { ...filter } }),
  pay: (id: number) => request<Fine>(`/fines/${id}/pay`, { method: 'POST' }),
  waive: (id: number) => request<Fine>(`/fines/${id}/waive`, { method: 'POST' }),
}
