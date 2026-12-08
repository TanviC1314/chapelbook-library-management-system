import { describe, expect, it } from 'vitest'
import { dueDateCalendar } from './calendar'

// Built from local parts so the expected day is the same in every time zone.
const loan = { loanId: 70, bookTitle: 'Clean Code', copyBarcode: 'CB-1', dueAt: new Date(2030, 11, 31, 12).toISOString() }

describe('dueDateCalendar', () => {
  it('makes an all-day event on the due date that ends the next day, across a year boundary', () => {
    const ics = dueDateCalendar(loan, new Date('2030-12-01T08:30:00.000Z'))

    expect(ics).toContain('DTSTART;VALUE=DATE:20301231\r\n')
    expect(ics).toContain('DTEND;VALUE=DATE:20310101\r\n')
    expect(ics).toContain('DTSTAMP:20301201T083000Z\r\n')
    expect(ics).toContain('UID:loan-70@chapelbook\r\n')
    expect(ics).toContain('SUMMARY:Return "Clean Code"\r\n')
    expect(ics).toContain('TRIGGER:-P1D\r\n')
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })

  it('escapes characters that have a meaning in iCalendar text', () => {
    const ics = dueDateCalendar({ ...loan, bookTitle: 'War, Peace; and\\more\nagain' })

    expect(ics).toContain('SUMMARY:Return "War\\, Peace\\; and\\\\more\\nagain"\r\n')
  })
})
