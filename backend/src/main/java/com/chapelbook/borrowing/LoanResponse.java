package com.chapelbook.borrowing;

import com.chapelbook.fine.FineCalculator;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * A loan as shown to the student or staff. {@code fineAmount} is only filled in where a fine is known
 * (the return response and the single-loan view); list views leave it null.
 * {@code renewalsLeft} is null for returned loans and counts how many more times the loan may be renewed.
 *
 * <p>{@code accruedFine} is the fine the loan has run up <em>so far</em> while it is still out and overdue:
 * nothing has been charged yet, because a fine is only raised on return, but the borrower should be able to
 * see what the delay is costing. It is null unless the loan is open and late. {@code accruedFineCapped} says
 * whether that amount has reached the per-loan cap, so a page can stop promising it will grow further; it is
 * null whenever {@code accruedFine} is.
 *
 * <p>{@code userEmail} is the borrower's email address, so staff chasing an overdue book can reach the
 * student without looking them up in the user list. Only the borrower and staff can ever read a loan, so
 * this exposes no address a caller could not already see.
 */
public record LoanResponse(
        Long id,
        Long bookId,
        String bookTitle,
        String copyBarcode,
        Long userId,
        String userName,
        String userEmail,
        Instant borrowedAt,
        Instant dueAt,
        Instant returnedAt,
        int renewalCount,
        Integer renewalsLeft,
        LoanStatus status,
        BigDecimal fineAmount,
        BigDecimal accruedFine,
        Boolean accruedFineCapped) {

    public static LoanResponse from(BorrowRecord loan, Instant now, BigDecimal fineAmount, int maxRenewals,
            BigDecimal finePerDay, BigDecimal maxFinePerLoan) {
        LoanStatus status = loan.isReturned() ? LoanStatus.RETURNED
                : loan.getDueAt().isBefore(now) ? LoanStatus.OVERDUE : LoanStatus.ACTIVE;
        Integer renewalsLeft = loan.isReturned() ? null : Math.max(0, maxRenewals - loan.getRenewalCount());
        BigDecimal accruedFine = status == LoanStatus.OVERDUE
                ? FineCalculator.fineFor(loan.getDueAt(), now, finePerDay, maxFinePerLoan)
                : null;
        Boolean accruedFineCapped = accruedFine == null ? null
                : accruedFine.compareTo(maxFinePerLoan) >= 0;
        return new LoanResponse(loan.getId(), loan.getCopy().getBook().getId(), loan.getCopy().getBook().getTitle(),
                loan.getCopy().getBarcode(), loan.getUser().getId(), loan.getUser().getFullName(),
                loan.getUser().getEmail(), loan.getBorrowedAt(),
                loan.getDueAt(), loan.getReturnedAt(), loan.getRenewalCount(), renewalsLeft, status, fineAmount,
                accruedFine, accruedFineCapped);
    }
}
