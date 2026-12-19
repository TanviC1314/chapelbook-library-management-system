package com.chapelbook.book;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chapelbook.borrowing.BorrowRecord;
import com.chapelbook.borrowing.BorrowRecordRepository;
import com.chapelbook.category.Category;
import com.chapelbook.category.CategoryRepository;
import com.chapelbook.support.PostgresTestContainerConfig;
import com.chapelbook.support.TestAuth;
import com.chapelbook.user.Role;
import com.chapelbook.user.User;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** GET /api/v1/books/{id}/my-history: whether the signed-in student has read this title before. */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestContainerConfig.class, TestAuth.class})
@Transactional
class ReadingHistoryIntegrationTest {

    private static final AtomicInteger SEQ = new AtomicInteger();

    @Autowired private MockMvc mvc;
    @Autowired private TestAuth auth;
    @Autowired private CategoryRepository categories;
    @Autowired private BookRepository books;
    @Autowired private BookCopyRepository copies;
    @Autowired private BorrowRecordRepository loans;

    private Category category;
    private User librarian;
    private User reader;
    private String readerToken;
    private Book book;

    @BeforeEach
    void setUp() {
        int n = SEQ.incrementAndGet();
        category = categories.saveAndFlush(new Category("Reading history cat " + n, null));
        librarian = auth.createUser(Role.LIBRARIAN);
        reader = auth.createUser(Role.STUDENT);
        readerToken = auth.bearer(reader);
        book = books.saveAndFlush(new Book("Read Before " + n, "Author", category));
    }

    private BookCopy copy(Book b) {
        BookCopy copy = new BookCopy(b, "RH-" + SEQ.incrementAndGet(), null);
        copy.setStatus(CopyStatus.AVAILABLE);
        return copies.saveAndFlush(copy);
    }

    /** A finished loan of {@code b} by {@code who}, borrowed {@code daysAgo} days back and returned a day later. */
    private BorrowRecord returnedLoan(Book b, User who, long daysAgo) {
        Instant borrowedAt = Instant.now().truncatedTo(ChronoUnit.MILLIS).minus(daysAgo, ChronoUnit.DAYS);
        BorrowRecord loan = new BorrowRecord(copy(b), who, librarian, null, borrowedAt,
                borrowedAt.plus(14, ChronoUnit.DAYS));
        loan.markReturned(borrowedAt.plus(1, ChronoUnit.DAYS));
        return loans.saveAndFlush(loan);
    }

    /** A loan of {@code b} by {@code who} that is still out, borrowed {@code daysAgo} days back. */
    private BorrowRecord openLoan(Book b, User who, long daysAgo) {
        Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
        return loans.saveAndFlush(new BorrowRecord(copy(b), who, librarian, null,
                now.minus(daysAgo, ChronoUnit.DAYS), now.plus(14 - daysAgo, ChronoUnit.DAYS)));
    }

    private String path() {
        return "/api/v1/books/" + book.getId() + "/my-history";
    }

    @Test
    void saysNothingWasBorrowedWhenTheReaderHasNeverHadTheTitle() throws Exception {
        copy(book);

        mvc.perform(get(path()).header("Authorization", readerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timesBorrowed").value(0))
                .andExpect(jsonPath("$.lastBorrowedAt").doesNotExist())
                .andExpect(jsonPath("$.lastReturnedAt").doesNotExist());
    }

    @Test
    void reportsTheDatesOfAFinishedLoan() throws Exception {
        BorrowRecord past = returnedLoan(book, reader, 60);

        mvc.perform(get(path()).header("Authorization", readerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timesBorrowed").value(1))
                .andExpect(jsonPath("$.lastBorrowedAt").value(past.getBorrowedAt().toString()))
                .andExpect(jsonPath("$.lastReturnedAt").value(past.getReturnedAt().toString()));
    }

    @Test
    void countsEveryLoanAndReportsTheMostRecentOne() throws Exception {
        returnedLoan(book, reader, 400);
        BorrowRecord latest = returnedLoan(book, reader, 30);
        returnedLoan(book, reader, 200);

        mvc.perform(get(path()).header("Authorization", readerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timesBorrowed").value(3))
                .andExpect(jsonPath("$.lastBorrowedAt").value(latest.getBorrowedAt().toString()));
    }

    @Test
    void leavesTheReturnDateOutWhileTheLatestLoanIsStillOut() throws Exception {
        returnedLoan(book, reader, 300);
        BorrowRecord current = openLoan(book, reader, 2);

        mvc.perform(get(path()).header("Authorization", readerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timesBorrowed").value(2))
                .andExpect(jsonPath("$.lastBorrowedAt").value(current.getBorrowedAt().toString()))
                .andExpect(jsonPath("$.lastReturnedAt").doesNotExist());
    }

    @Test
    void anotherStudentsLoansAreNeverCounted() throws Exception {
        User someoneElse = auth.createUser(Role.STUDENT);
        returnedLoan(book, someoneElse, 20);
        returnedLoan(book, someoneElse, 10);

        mvc.perform(get(path()).header("Authorization", readerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timesBorrowed").value(0));

        mvc.perform(get(path()).header("Authorization", auth.bearer(someoneElse)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timesBorrowed").value(2));
    }

    @Test
    void loansOfOtherTitlesAreNotCounted() throws Exception {
        Book other = books.saveAndFlush(new Book("Other Title " + SEQ.incrementAndGet(), "Author", category));
        returnedLoan(other, reader, 15);
        returnedLoan(book, reader, 5);

        mvc.perform(get(path()).header("Authorization", readerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timesBorrowed").value(1));
    }

    @Test
    void unknownTitleIsNotFound() throws Exception {
        mvc.perform(get("/api/v1/books/999999/my-history").header("Authorization", readerToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void onlyStudentsHaveAReadingHistoryAndAnonymousMayNot() throws Exception {
        mvc.perform(get(path()).header("Authorization", auth.bearerFor(Role.LIBRARIAN))).andExpect(status().isForbidden());
        mvc.perform(get(path()).header("Authorization", auth.bearerFor(Role.ADMIN))).andExpect(status().isForbidden());
        mvc.perform(get(path())).andExpect(status().isUnauthorized());
    }
}
