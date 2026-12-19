package com.chapelbook.book;

import com.chapelbook.borrowing.BorrowRecordRepository;
import com.chapelbook.category.Category;
import com.chapelbook.category.CategoryRepository;
import com.chapelbook.common.BusinessRuleException;
import com.chapelbook.common.ConflictException;
import com.chapelbook.common.PageResponse;
import com.chapelbook.common.ResourceNotFoundException;
import com.chapelbook.reservation.ReservationRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookService {

    static final int MAX_PAGE_SIZE = 100;
    static final int MAX_POPULAR_LIMIT = 20;
    static final int MAX_POPULAR_DAYS = 365;

    private final BookRepository books;
    private final BookCopyRepository copies;
    private final CategoryRepository categories;
    private final ReservationRepository reservations;
    private final BorrowRecordRepository loans;
    private final Clock clock;

    public BookService(BookRepository books, BookCopyRepository copies, CategoryRepository categories,
            ReservationRepository reservations, BorrowRecordRepository loans, Clock clock) {
        this.books = books;
        this.copies = copies;
        this.categories = categories;
        this.reservations = reservations;
        this.loans = loans;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public BookResponse get(Long id) {
        Book book = find(id);
        return BookResponse.from(book, availabilityFor(List.of(id)).getOrDefault(id, BookAvailability.NONE));
    }

    /** The catalogue: filter by text, category and availability, one page at a time. */
    @Transactional(readOnly = true)
    public PageResponse<BookResponse> search(String text, Long categoryId, boolean availableOnly, BookSort sort,
            int page, int size) {
        Specification<Book> filter = Specification.where(BookSpecifications.matchesText(text))
                .and(BookSpecifications.inCategory(categoryId))
                .and(BookSpecifications.hasAvailableCopy(availableOnly));
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                sort.toSort());
        Page<Book> result = books.findAll(filter, pageable);
        Map<Long, BookAvailability> availability = availabilityFor(result.getContent().stream().map(Book::getId).toList());
        return PageResponse.of(result,
                book -> BookResponse.from(book, availability.getOrDefault(book.getId(), BookAvailability.NONE)));
    }

    @Transactional
    public BookResponse create(BookRequest request) {
        Category category = category(request.categoryId());
        String isbn = normaliseIsbn(request.isbn());
        if (isbn != null && books.existsByIsbn(isbn)) {
            throw new ConflictException("A book with this ISBN already exists.");
        }
        Book book = new Book(request.title(), request.author(), category);
        apply(book, request, isbn);
        Book saved = books.saveAndFlush(book);
        return BookResponse.from(saved, BookAvailability.NONE);
    }

    @Transactional
    public BookResponse update(Long id, BookRequest request) {
        Book book = find(id);
        String isbn = normaliseIsbn(request.isbn());
        boolean isbnChanged = isbn != null && !isbn.equals(book.getIsbn());
        if (isbnChanged && books.existsByIsbn(isbn)) {
            throw new ConflictException("A book with this ISBN already exists.");
        }
        book.setTitle(request.title());
        book.setAuthor(request.author());
        book.setCategory(category(request.categoryId()));
        apply(book, request, isbn);
        Book saved = books.saveAndFlush(book);
        return BookResponse.from(saved, availabilityFor(List.of(id)).getOrDefault(id, BookAvailability.NONE));
    }

    /** The most borrowed titles in the last {@code days} days, up to {@code limit} books, ranked by borrow count. */
    @Transactional(readOnly = true)
    public List<BookResponse> popular(int days, int limit) {
        int safeDays = Math.max(1, Math.min(MAX_POPULAR_DAYS, days));
        int safeLimit = Math.max(1, Math.min(MAX_POPULAR_LIMIT, limit));
        Instant from = Instant.now(clock).minus(safeDays, ChronoUnit.DAYS);
        List<Long> ids = loans.findMostBorrowedBookIds(from, PageRequest.of(0, safeLimit));
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, BookAvailability> availability = availabilityFor(ids);
        return ids.stream()
                .map(id -> books.findById(id).map(b -> BookResponse.from(b, availability.getOrDefault(id, BookAvailability.NONE))))
                .flatMap(Optional::stream)
                .toList();
    }

    /**
     * Where to find a title on the shelves: the locations of its copies that are available right now, with a count
     * for each. Barcodes and copy statuses stay staff-only, so this is safe for a student to see.
     */
    @Transactional(readOnly = true)
    public List<ShelfLocationResponse> shelfLocations(Long bookId) {
        find(bookId);
        return copies.findAvailableShelfLocations(bookId).stream()
                .map(row -> new ShelfLocationResponse(row.getShelfLocation(), row.getAvailableCopies()))
                .toList();
    }

    /**
     * When a title can be expected back: the soonest due date among the copies that are out on loan.
     * Due dates are not personal, so this is safe for any reader to see; borrowers' names are not exposed.
     */
    @Transactional(readOnly = true)
    public NextReturnResponse nextReturn(Long bookId) {
        find(bookId);
        long onLoan = loans.countByCopyBookIdAndReturnedAtIsNull(bookId);
        if (onLoan == 0) {
            return NextReturnResponse.nothingOut();
        }
        Instant dueAt = loans.findEarliestDueAtForBook(bookId).orElse(null);
        boolean overdue = dueAt != null && dueAt.isBefore(Instant.now(clock));
        return new NextReturnResponse(dueAt, onLoan, overdue);
    }

    /**
     * Whether the signed-in reader has borrowed this title before, and when they last did. Scoped to the
     * caller's own loans, so one reader never learns anything about another reader's borrowing.
     */
    @Transactional(readOnly = true)
    public ReadingHistoryResponse readingHistory(Long bookId, Long userId) {
        find(bookId);
        long timesBorrowed = loans.countByUserIdAndCopyBookId(userId, bookId);
        if (timesBorrowed == 0) {
            return ReadingHistoryResponse.never();
        }
        return loans.findFirstByUserIdAndCopyBookIdOrderByBorrowedAtDescIdDesc(userId, bookId)
                .map(last -> new ReadingHistoryResponse(timesBorrowed, last.getBorrowedAt(), last.getReturnedAt()))
                .orElseGet(ReadingHistoryResponse::never);
    }

    @Transactional
    public void delete(Long id) {
        Book book = find(id);
        if (copies.existsByBookId(id) || reservations.existsByBookId(id)) {
            throw new ConflictException(
                    "This book has copies or reservations, so its history must be kept. Withdraw its copies instead.");
        }
        books.delete(book);
    }

    @Transactional(readOnly = true)
    public Book find(Long id) {
        return books.findById(id).orElseThrow(() -> new ResourceNotFoundException("Book not found."));
    }

    /** Live availability for a set of books using two grouped queries, whatever the number of books. */
    @Transactional(readOnly = true)
    public Map<Long, BookAvailability> availabilityFor(Collection<Long> bookIds) {
        Map<Long, int[]> counts = new HashMap<>(); // [total in circulation, available, pending]
        if (bookIds.isEmpty()) {
            return Map.of();
        }
        for (CopyStatusCount row : copies.countByBookIds(bookIds)) {
            int[] c = counts.computeIfAbsent(row.getBookId(), k -> new int[3]);
            if (row.getStatus() == CopyStatus.AVAILABLE) {
                c[1] += (int) row.getTotal();
            }
            if (row.getStatus() == CopyStatus.AVAILABLE || row.getStatus() == CopyStatus.ON_LOAN
                    || row.getStatus() == CopyStatus.HELD) {
                c[0] += (int) row.getTotal();
            }
        }
        for (ReservationRepository.PendingCount row : reservations.countPendingByBookIds(bookIds)) {
            counts.computeIfAbsent(row.getBookId(), k -> new int[3])[2] = (int) row.getTotal();
        }
        Map<Long, BookAvailability> result = new HashMap<>();
        counts.forEach((id, c) -> result.put(id, new BookAvailability(c[0], c[1], c[2])));
        return result;
    }

    private Category category(Long id) {
        return categories.findById(id).orElseThrow(() -> new BusinessRuleException("Category does not exist."));
    }

    private static void apply(Book book, BookRequest request, String isbn) {
        book.setIsbn(isbn);
        book.setPublisher(blankToNull(request.publisher()));
        book.setPublicationYear(request.publicationYear());
        book.setDescription(blankToNull(request.description()));
    }

    /** Strips hyphens and spaces so "978-0-13-235088-4" and "9780132350884" are the same ISBN. */
    static String normaliseIsbn(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String isbn = raw.replaceAll("[\\s-]", "").toUpperCase();
        if (!isbn.matches("^(\\d{9}[\\dX]|\\d{13})$")) {
            throw new BusinessRuleException("An ISBN must have 10 or 13 digits.");
        }
        return isbn;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
