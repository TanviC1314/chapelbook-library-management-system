package com.chapelbook.book;

/**
 * A physical copy as staff see it. {@code holder} names the student the copy is with — on loan or waiting
 * on the hold shelf — and is null whenever nobody has it.
 */
public record CopyResponse(Long id, Long bookId, String barcode, CopyStatus status, String shelfLocation,
        CopyHolder holder) {

    public static CopyResponse from(BookCopy copy) {
        return from(copy, null);
    }

    public static CopyResponse from(BookCopy copy, CopyHolder holder) {
        return new CopyResponse(copy.getId(), copy.getBook().getId(), copy.getBarcode(), copy.getStatus(),
                copy.getShelfLocation(), holder);
    }
}
