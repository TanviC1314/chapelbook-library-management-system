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

/** GET /api/v1/books/{id}/next-return: when a title that is out can be expected back. */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestContainerConfig.class, TestAuth.class})
@Transactional
class NextReturnIntegrationTest {

    private static final AtomicInteger SEQ = new AtomicInteger();

    @Autowired private MockMvc mvc;
    @Autowired private TestAuth auth;
    @Autowired private CategoryRepository categories;
    @Autowired private BookRepository books;
    @Autowired private BookCopyRepository copies;
    @Autowired private BorrowRecordRepository loans;

    private Category category;
    private User librarian;
    private String student;
    private Book book;

    @BeforeEach
    void setUp() {
        int n = SEQ.incrementAndGet();
        category = categories.saveAndFlush(new Category("Next return cat " + n, null));
        librarian = auth.createUser(Role.LIBRARIAN);
        student = auth.bearer(auth.createUser(Role.STUDENT));
        book = books.saveAndFlush(new Book("Borrowed Book " + n, "Author", category));
    }

    private BookCopy copy(Book b, CopyStatus status) {
        BookCopy copy = new BookCopy(b, "NR-" + SEQ.incrementAndGet(), null);
        copy.setStatus(status);
        return copies.saveAndFlush(copy);
    }

    /** An open loan of a copy, due {@code dueInDays} from now (negative for a loan already past its date). */
    private BorrowRecord loan(BookCopy copy, long dueInDays) {
        // Milliseconds only: the due date is read back through an aggregate query, and the column keeps
        // less precision than Instant.now() offers.
        Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
        return loans.saveAndFlush(new BorrowRecord(copy, auth.createUser(Role.STUDENT), librarian, null,
                now.minus(7, ChronoUnit.DAYS), now.plus(dueInDays, ChronoUnit.DAYS)));
    }

    private String path() {
        return "/api/v1/books/" + book.getId() + "/next-return";
    }

    @Test
    void reportsTheSoonestDueDateOfTheCopiesThatAreOut() throws Exception {
        loan(copy(book, CopyStatus.ON_LOAN), 21);
        BorrowRecord soonest = loan(copy(book, CopyStatus.ON_LOAN), 3);
        loan(copy(book, CopyStatus.ON_LOAN), 10);

        mvc.perform(get(path()).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.copiesOnLoan").value(3))
                .andExpect(jsonPath("$.overdue").value(false))
                .andExpect(jsonPath("$.dueAt").value(soonest.getDueAt().toString()));
    }

    @Test
    void saysNothingIsOutWhenEveryCopyIsOnTheShelf() throws Exception {
        copy(book, CopyStatus.AVAILABLE);

        mvc.perform(get(path()).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.copiesOnLoan").value(0))
                .andExpect(jsonPath("$.dueAt").doesNotExist())
                .andExpect(jsonPath("$.overdue").value(false));
    }

    @Test
    void marksTheWaitAsOverdueWhenTheSoonestCopyIsAlreadyLate() throws Exception {
        loan(copy(book, CopyStatus.ON_LOAN), -2);
        loan(copy(book, CopyStatus.ON_LOAN), 9);

        mvc.perform(get(path()).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.copiesOnLoan").value(2))
                .andExpect(jsonPath("$.overdue").value(true));
    }

    @Test
    void returnedLoansAreNotCounted() throws Exception {
        BorrowRecord returned = loan(copy(book, CopyStatus.AVAILABLE), 2);
        returned.markReturned(Instant.now());
        loans.saveAndFlush(returned);
        BorrowRecord stillOut = loan(copy(book, CopyStatus.ON_LOAN), 6);

        mvc.perform(get(path()).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.copiesOnLoan").value(1))
                .andExpect(jsonPath("$.dueAt").value(stillOut.getDueAt().toString()));
    }

    @Test
    void loansOfOtherTitlesAreNotCounted() throws Exception {
        Book other = books.saveAndFlush(new Book("Other Title " + SEQ.incrementAndGet(), "Author", category));
        loan(copy(other, CopyStatus.ON_LOAN), 1);
        BorrowRecord mine = loan(copy(book, CopyStatus.ON_LOAN), 8);

        mvc.perform(get(path()).header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.copiesOnLoan").value(1))
                .andExpect(jsonPath("$.dueAt").value(mine.getDueAt().toString()));
    }

    @Test
    void unknownTitleIsNotFound() throws Exception {
        mvc.perform(get("/api/v1/books/999999/next-return").header("Authorization", student))
                .andExpect(status().isNotFound());
    }

    @Test
    void everyAuthenticatedRoleMaySeeItAndAnonymousMayNot() throws Exception {
        mvc.perform(get(path()).header("Authorization", auth.bearerFor(Role.LIBRARIAN))).andExpect(status().isOk());
        mvc.perform(get(path()).header("Authorization", auth.bearerFor(Role.ADMIN))).andExpect(status().isOk());
        mvc.perform(get(path())).andExpect(status().isUnauthorized());
    }
}
