package com.chapelbook.reservation;

import java.time.Instant;

/**
 * A reservation as shown to its owner or to staff. {@code queuePosition} is 1 for the next student in
 * line and only present while the reservation is PENDING; {@code copyBarcode} and {@code readyUntil}
 * are present while a copy is being held (READY). {@code expectedAvailableAt} is when the copy that
 * should reach this student is due back, so a waiting student can see roughly how long the wait is; it
 * is only present while PENDING, and null when no copy on loan is due to come their way.
 */
public record ReservationResponse(
        Long id,
        Long bookId,
        String bookTitle,
        Long userId,
        String userName,
        ReservationStatus status,
        Instant reservedAt,
        Instant readyUntil,
        String copyBarcode,
        Long queuePosition,
        Instant expectedAvailableAt) {

    public static ReservationResponse from(Reservation r, Long queuePosition, Instant expectedAvailableAt) {
        boolean holding = r.getStatus() == ReservationStatus.READY && r.getCopy() != null;
        return new ReservationResponse(r.getId(), r.getBook().getId(), r.getBook().getTitle(), r.getUser().getId(),
                r.getUser().getFullName(), r.getStatus(), r.getReservedAt(), r.getReadyUntil(),
                holding ? r.getCopy().getBarcode() : null, queuePosition, expectedAvailableAt);
    }
}
