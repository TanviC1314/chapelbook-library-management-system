package com.chapelbook.borrowing;

import java.math.BigDecimal;

/**
 * Whether a student may take another book out right now, and why not when they may not. The three reasons
 * are exactly the rules the desk applies when a book is issued: the per-student loan limit, an unreturned
 * overdue book, and unpaid fines above the policy threshold.
 *
 * @param onLoan           books the student has out at the moment
 * @param maxLoans         books one student may have out at once
 * @param remaining        free slots under that limit, never negative
 * @param atLoanLimit      the limit is reached, so nothing more can be borrowed until a book goes back
 * @param hasOverdueBook   a book is past its due date and still out
 * @param unpaidFines      what the student owes right now
 * @param finesBlockedAbove the balance above which borrowing stops
 * @param blockedByFines   the balance is above that threshold
 * @param canBorrow        none of the three rules stands in the way
 */
public record BorrowingAllowanceResponse(
        long onLoan,
        int maxLoans,
        long remaining,
        boolean atLoanLimit,
        boolean hasOverdueBook,
        BigDecimal unpaidFines,
        BigDecimal finesBlockedAbove,
        boolean blockedByFines,
        boolean canBorrow) {

    /** Derives the verdict from the student's position and the library's policy. */
    public static BorrowingAllowanceResponse of(long onLoan, int maxLoans, boolean hasOverdueBook,
            BigDecimal unpaidFines, BigDecimal finesBlockedAbove) {
        long remaining = Math.max(0, maxLoans - onLoan);
        boolean atLoanLimit = onLoan >= maxLoans;
        boolean blockedByFines = unpaidFines.compareTo(finesBlockedAbove) > 0;
        return new BorrowingAllowanceResponse(onLoan, maxLoans, remaining, atLoanLimit, hasOverdueBook, unpaidFines,
                finesBlockedAbove, blockedByFines, !atLoanLimit && !hasOverdueBook && !blockedByFines);
    }
}
