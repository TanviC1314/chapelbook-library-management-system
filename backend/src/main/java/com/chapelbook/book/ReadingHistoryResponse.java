package com.chapelbook.book;

import java.time.Instant;

/**
 * Whether the signed-in reader has borrowed this title before. {@code timesBorrowed} counts every loan
 * of the title by that reader, returned ones included; {@code lastBorrowedAt} and {@code lastReturnedAt}
 * come from their most recent loan, and {@code lastReturnedAt} is null while that loan is still out.
 */
public record ReadingHistoryResponse(long timesBorrowed, Instant lastBorrowedAt, Instant lastReturnedAt) {

    static ReadingHistoryResponse never() {
        return new ReadingHistoryResponse(0, null, null);
    }
}
