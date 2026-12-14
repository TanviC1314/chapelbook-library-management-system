/** A small iCalendar (RFC 5545) writer, enough to put a loan's due date in the student's own calendar. */

const pad = (n: number) => String(n).padStart(2, '0')

/** A calendar day in the viewer's time zone, which is the day the page shows them. */
const day = (date: Date) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`

const escapeText = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

export interface DueEvent {
  loanId: number
  bookTitle: string
  copyBarcode: string
  dueAt: string
}

/** An all-day event on the due date, with a reminder the day before. */
export function dueDateCalendar(loan: DueEvent, now: Date = new Date()): string {
  const due = new Date(loan.dueAt)
  const next = new Date(due.getFullYear(), due.getMonth(), due.getDate() + 1)
  const summary = escapeText(`Return "${loan.bookTitle}"`)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ChapelBook//Library//EN',
    'BEGIN:VEVENT',
    `UID:loan-${loan.loanId}@chapelbook`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART;VALUE=DATE:${day(due)}`,
    `DTEND;VALUE=DATE:${day(next)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${escapeText(`Library book due today, copy ${loan.copyBarcode}.`)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

export function downloadDueDate(loan: DueEvent): void {
  const url = URL.createObjectURL(new Blob([dueDateCalendar(loan)], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `chapelbook-due-${loan.loanId}.ics`
  a.click()
  URL.revokeObjectURL(url)
}

/** An instant in UTC, for a timed event that must land at the same moment everywhere. */
const instant = (date: Date) =>
  `${date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`

export interface SeatBookingEvent {
  bookingId: number
  seatLabel: string
  zone: string
  startsAt: string
  endsAt: string
}

/** A timed event for a study seat booking, at the seat's start and end time. */
export function seatBookingCalendar(booking: SeatBookingEvent, now: Date = new Date()): string {
  const summary = escapeText(`Study seat ${booking.seatLabel}`)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ChapelBook//Library//EN',
    'BEGIN:VEVENT',
    `UID:seat-booking-${booking.bookingId}@chapelbook`,
    `DTSTAMP:${instant(now)}`,
    `DTSTART:${instant(new Date(booking.startsAt))}`,
    `DTEND:${instant(new Date(booking.endsAt))}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${escapeText(`Library study seat booking, zone ${booking.zone}.`)}`,
    `LOCATION:${escapeText(`Seat ${booking.seatLabel}, ${booking.zone}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

export function downloadSeatBooking(booking: SeatBookingEvent): void {
  const url = URL.createObjectURL(new Blob([seatBookingCalendar(booking)], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `chapelbook-seat-${booking.bookingId}.ics`
  a.click()
  URL.revokeObjectURL(url)
}
