import type { Copy, CopyHolder } from '../api/types'
import { describeDue, formatDate } from './format'

/** What a holder line says about a copy: the heading, the dates, and whether it should read as a warning. */
export interface HolderLine {
  /** Who has it, without the name: "On loan to", "Held for". */
  lead: string
  /** The dates, as one phrase: "due 5 Mar 2030 · 2 days overdue". */
  detail: string
  /** True when the loan is late, so the row can be shown in red. */
  late: boolean
}

/**
 * A copy's holder line for the staff copies table. Returns null whenever nobody has the copy, and also when
 * the status and the holder disagree — a copy on the shelf with a holder, or one on loan without one — so a
 * stale record can never claim a student has a book they have given back.
 */
export function describeHolder(copy: Copy, now: number = Date.now()): HolderLine | null {
  const holder: CopyHolder | null = copy.holder
  if (!holder) return null
  if (copy.status === 'ON_LOAN' && holder.kind === 'LOAN') {
    return {
      lead: 'On loan to',
      detail: `due ${formatDate(holder.until)} · ${describeDue(holder.until, now)}`,
      late: holder.overdue,
    }
  }
  if (copy.status === 'HELD' && holder.kind === 'HOLD') {
    return {
      lead: 'Held for',
      detail: `to collect by ${formatDate(holder.until)}`,
      late: false,
    }
  }
  return null
}
