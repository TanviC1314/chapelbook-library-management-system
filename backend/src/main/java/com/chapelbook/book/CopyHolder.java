package com.chapelbook.book;

import com.chapelbook.borrowing.BorrowRecord;
import com.chapelbook.reservation.Reservation;
import java.time.Instant;

/**
 * Who a copy is with, for the staff copies list. A copy is only ever with one person: either a student has
 * it out on loan ({@code LOAN}) or it is on the hold shelf waiting to be collected ({@code HOLD}). Every
 * other status — on the shelf, lost, withdrawn — has nobody, and the holder is then null.
 *
 * <p>{@code since} is when that started (the loan was issued, or the copy was put aside) and {@code until}
 * is the deadline it runs to (the due date, or the end of the collection window). {@code overdue} is only
 * ever true for a loan that is already past its due date; a hold that has run out is cleared by the expiry
 * job rather than shown as late.
 *
 * <p>This names a student and their email address, so it is only ever served from the staff-only copies
 * endpoints, which already show who has a book out on the loans page.
 */
public record CopyHolder(
        Kind kind,
        Long userId,
        String userName,
        String userEmail,
        Instant since,
        Instant until,
        boolean overdue) {

    public enum Kind {
        /** A student has the copy out. */
        LOAN,
        /** The copy is held on the hold shelf for the student who reserved it. */
        HOLD
    }

    public static CopyHolder ofLoan(BorrowRecord loan, Instant now) {
        return new CopyHolder(Kind.LOAN, loan.getUser().getId(), loan.getUser().getFullName(),
                loan.getUser().getEmail(), loan.getBorrowedAt(), loan.getDueAt(), loan.isOverdueAt(now));
    }

    public static CopyHolder ofHold(Reservation reservation) {
        return new CopyHolder(Kind.HOLD, reservation.getUser().getId(), reservation.getUser().getFullName(),
                reservation.getUser().getEmail(), reservation.getReservedAt(), reservation.getReadyUntil(), false);
    }
}
