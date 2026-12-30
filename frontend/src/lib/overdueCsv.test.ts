import { describe, expect, it } from 'vitest'
import { makeLoan } from '../test/fixtures'
import { daysLate, overdueCsv } from './overdueCsv'

// Built from local parts so the expected day is the same in every time zone.
const due = (y: number, m: number, d: number) => new Date(y, m - 1, d, 9).toISOString()

const now = new Date(2030, 2, 20, 9).getTime()

describe('daysLate', () => {
  it('counts whole days past the due date and never goes negative', () => {
    expect(daysLate(due(2030, 3, 15), now)).toBe(5)
    expect(daysLate(due(2030, 3, 20), now)).toBe(0)
    expect(daysLate(due(2030, 3, 25), now)).toBe(0)
  })
})

describe('overdueCsv', () => {
  it('writes a header and one row per loan, with the borrower, the days late and the fine so far', () => {
    const csv = overdueCsv(
      [
        makeLoan({
          id: 1,
          userName: 'Ann Patel',
          userEmail: 'ann@example.com',
          bookTitle: 'Clean Code',
          copyBarcode: 'CB-01',
          dueAt: due(2030, 3, 15),
          status: 'OVERDUE',
          accruedFine: 1.5,
        }),
      ],
      now,
    )

    expect(csv.split('\r\n')[0]).toBe('Student,Email,Book,Barcode,Due date,Days late,Fine so far')
    expect(csv.split('\r\n')[1]).toBe('Ann Patel,ann@example.com,Clean Code,CB-01,2030-03-15,5,1.50')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('writes a zero fine when nothing has accrued yet', () => {
    const csv = overdueCsv([makeLoan({ dueAt: due(2030, 3, 19), accruedFine: null })], now)

    expect(csv).toContain(',1,0.00\r\n')
  })

  it('quotes a field that contains a comma or a quote, doubling the quote', () => {
    const csv = overdueCsv([makeLoan({ userName: 'Patel, Ann', bookTitle: 'The "Good" Book', dueAt: due(2030, 3, 18) })], now)

    expect(csv).toContain('"Patel, Ann"')
    expect(csv).toContain('"The ""Good"" Book"')
  })

  it('is just the header when nothing is overdue', () => {
    expect(overdueCsv([], now)).toBe('Student,Email,Book,Barcode,Due date,Days late,Fine so far\r\n')
  })
})
