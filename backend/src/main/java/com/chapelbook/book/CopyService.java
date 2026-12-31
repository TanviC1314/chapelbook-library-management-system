package com.chapelbook.book;

import com.chapelbook.borrowing.BorrowRecord;
import com.chapelbook.borrowing.BorrowRecordRepository;
import com.chapelbook.common.BusinessRuleException;
import com.chapelbook.common.ConflictException;
import com.chapelbook.common.ResourceNotFoundException;
import com.chapelbook.reservation.Reservation;
import com.chapelbook.reservation.ReservationRepository;
import com.chapelbook.reservation.ReservationService;
import com.chapelbook.reservation.ReservationStatus;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Staff management of physical copies. Locks are always taken in the same order, title first and then
 * copy, which is the order the reservation queue uses, so the two can never deadlock each other.
 */
@Service
public class CopyService {

    private static final Set<CopyStatus> STAFF_SETTABLE = Set.of(CopyStatus.AVAILABLE, CopyStatus.LOST, CopyStatus.WITHDRAWN);
    private static final Set<CopyStatus> STAFF_CHANGEABLE = STAFF_SETTABLE;

    private final BookRepository books;
    private final BookCopyRepository copies;
    private final ReservationService reservationService;
    private final BorrowRecordRepository loans;
    private final ReservationRepository reservations;
    private final Clock clock;

    public CopyService(BookRepository books, BookCopyRepository copies, ReservationService reservationService,
            BorrowRecordRepository loans, ReservationRepository reservations, Clock clock) {
        this.books = books;
        this.copies = copies;
        this.reservationService = reservationService;
        this.loans = loans;
        this.reservations = reservations;
        this.clock = clock;
    }

    /**
     * Every copy of a title, each with the student who has it: the borrower of a copy that is out, or the
     * student a held copy is waiting for. The two lookups are done once for the whole title rather than once
     * per copy, so the list stays three queries however many copies a title has.
     */
    @Transactional(readOnly = true)
    public List<CopyResponse> list(Long bookId) {
        if (!books.existsById(bookId)) {
            throw new ResourceNotFoundException("Book not found.");
        }
        Instant now = clock.instant();
        Map<Long, BorrowRecord> openLoans = loans.findByCopyBookIdAndReturnedAtIsNull(bookId).stream()
                .collect(Collectors.toMap(loan -> loan.getCopy().getId(), Function.identity(), (a, b) -> a));
        Map<Long, Reservation> holds = reservations.findByBookIdAndStatus(bookId, ReservationStatus.READY).stream()
                .filter(reservation -> reservation.getCopy() != null)
                .collect(Collectors.toMap(reservation -> reservation.getCopy().getId(), Function.identity(),
                        (a, b) -> a));
        return copies.findByBookIdOrderByBarcode(bookId).stream()
                .map(copy -> CopyResponse.from(copy, holderOf(copy, openLoans.get(copy.getId()),
                        holds.get(copy.getId()), now)))
                .toList();
    }

    /**
     * Who the copy is with. The status decides which record is believed, so a stale loan or hold row can
     * never make a copy on the shelf look as though someone has it.
     */
    private static CopyHolder holderOf(BookCopy copy, BorrowRecord loan, Reservation hold, Instant now) {
        if (copy.getStatus() == CopyStatus.ON_LOAN && loan != null) {
            return CopyHolder.ofLoan(loan, now);
        }
        if (copy.getStatus() == CopyStatus.HELD && hold != null) {
            return CopyHolder.ofHold(hold);
        }
        return null;
    }

    /** The holder of a single copy, for the responses that return one copy. */
    private CopyHolder holderOf(BookCopy copy) {
        return holderOf(copy,
                copy.getStatus() == CopyStatus.ON_LOAN
                        ? loans.findByCopyIdAndReturnedAtIsNull(copy.getId()).orElse(null) : null,
                copy.getStatus() == CopyStatus.HELD
                        ? reservations.findByCopyIdAndStatus(copy.getId(), ReservationStatus.READY).orElse(null)
                        : null,
                clock.instant());
    }

    /** Adds a copy to the shelf. If students are waiting for this title, the oldest one gets it straight away. */
    @Transactional
    public CopyResponse add(Long bookId, CopyRequest request) {
        Book book = books.findByIdForUpdate(bookId).orElseThrow(() -> new ResourceNotFoundException("Book not found."));
        String barcode = request.barcode().trim();
        if (copies.existsByBarcode(barcode)) {
            throw new ConflictException("A copy with barcode \"" + barcode + "\" already exists.");
        }
        BookCopy copy = copies.saveAndFlush(new BookCopy(book, barcode, blankToNull(request.shelfLocation())));
        reservationService.serveQueue(bookId);
        return CopyResponse.from(copy, holderOf(copy));
    }

    @Transactional
    public CopyResponse update(Long copyId, CopyUpdateRequest request) {
        Long bookId = copies.findById(copyId).orElseThrow(() -> new ResourceNotFoundException("Copy not found."))
                .getBook().getId();
        books.findByIdForUpdate(bookId);
        BookCopy copy = copies.findByIdForUpdate(copyId)
                .orElseThrow(() -> new ResourceNotFoundException("Copy not found."));

        if (request.shelfLocation() != null) {
            copy.setShelfLocation(blankToNull(request.shelfLocation()));
        }
        boolean backOnShelf = false;
        if (request.status() != null && request.status() != copy.getStatus()) {
            if (!STAFF_SETTABLE.contains(request.status())) {
                throw new BusinessRuleException("A copy's status can only be set to AVAILABLE, LOST or WITHDRAWN.");
            }
            if (!STAFF_CHANGEABLE.contains(copy.getStatus())) {
                throw new BusinessRuleException("A copy that is " + copy.getStatus().name().toLowerCase()
                        .replace('_', ' ') + " cannot be changed here. Return it or cancel the reservation first.");
            }
            backOnShelf = request.status() == CopyStatus.AVAILABLE;
            copy.setStatus(request.status());
        }
        BookCopy saved = copies.saveAndFlush(copy);
        if (backOnShelf) {
            reservationService.serveQueue(bookId);
        }
        return CopyResponse.from(saved, holderOf(saved));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
