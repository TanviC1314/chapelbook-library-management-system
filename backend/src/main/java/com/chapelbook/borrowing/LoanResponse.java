package com.chapelbook.borrowing;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * A loan as shown to the student or staff. {@code fineAmount} is only filled in where a fine is known
 * (the return response and the single-loan view); list views leave it null.
 * {@code renewalsLeft} is null for returned loans and counts how many more times the loan may be renewed.
 */
public record LoanResponse(
        Long id,
        Long bookId,
        String bookTitle,
        String copyBarcode,
        Long userId,
        String userName,
        Instant borrowedAt,
        Instant dueAt,
        Instant returnedAt,
        int renewalCount,
        Integer renewalsLeft,
        LoanStatus status,
        BigDecimal fineAmount) {

    public static LoanResponse from(BorrowRecord loan, Instant now, BigDecimal fineAmount, int maxRenewals) {
        LoanStatus status = loan.isReturned() ? LoanStatus.RETURNED
                : loan.getDueAt().isBefore(now) ? LoanStatus.OVERDUE : LoanStatus.ACTIVE;
        Integer renewalsLeft = loan.isReturned() ? null : Math.max(0, maxRenewals - loan.getRenewalCount());
        return new LoanResponse(loan.getId(), loan.getCopy().getBook().getId(), loan.getCopy().getBook().getTitle(),
                loan.getCopy().getBarcode(), loan.getUser().getId(), loan.getUser().getFullName(), loan.getBorrowedAt(),
                loan.getDueAt(), loan.getReturnedAt(), loan.getRenewalCount(), renewalsLeft, status, fineAmount);
    }
}
