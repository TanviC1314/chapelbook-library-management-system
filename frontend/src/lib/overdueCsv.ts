import type { Loan } from '../api/types'
import { daysUntil } from './format'

/**
 * The overdue chasing list as a CSV file: one row per loan that is out and late, with the borrower's
 * name and email so the library can write to them, and how late the book is. Amounts are written as
 * plain numbers without a currency symbol, so a spreadsheet adds them up rather than reading text.
 */

const pad = (n: number) => String(n).padStart(2, '0')

/** A date as the page shows it, in the viewer's own time zone, written the way a spreadsheet reads it. */
function isoDay(iso: string): string {
  const date = new Date(iso)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** A field is quoted only when it has to be, and any quote inside it is doubled, as RFC 4180 asks. */
function cell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export const OVERDUE_CSV_HEADER = ['Student', 'Email', 'Book', 'Barcode', 'Due date', 'Days late', 'Fine so far'] as const

/** Whole days a loan is past its due date; never negative. */
export function daysLate(dueAt: string, now: number = Date.now()): number {
  return Math.max(0, -daysUntil(dueAt, now))
}

export function overdueCsv(loans: Loan[], now: number = Date.now()): string {
  const rows = loans.map((loan) =>
    [
      loan.userName,
      loan.userEmail,
      loan.bookTitle,
      loan.copyBarcode,
      isoDay(loan.dueAt),
      daysLate(loan.dueAt, now),
      (loan.accruedFine ?? 0).toFixed(2),
    ]
      .map(cell)
      .join(','),
  )
  return [OVERDUE_CSV_HEADER.join(','), ...rows].join('\r\n') + '\r\n'
}

/** Hands the browser the chasing list as a dated file, the same way the circulation report is exported. */
export function downloadOverdueCsv(loans: Loan[], now: number = Date.now()): void {
  const url = URL.createObjectURL(new Blob([overdueCsv(loans, now)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `chapelbook-overdue-${isoDay(new Date(now).toISOString())}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
