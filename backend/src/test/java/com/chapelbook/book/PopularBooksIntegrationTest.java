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

@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestContainerConfig.class, TestAuth.class})
@Transactional
class PopularBooksIntegrationTest {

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

    @BeforeEach
    void setUp() {
        int n = SEQ.incrementAndGet();
        category = categories.saveAndFlush(new Category("Popular cat " + n, null));
        librarian = auth.createUser(Role.LIBRARIAN);
        student = auth.bearer(auth.createUser(Role.STUDENT));
    }

    private Book book(String title) {
        return books.saveAndFlush(new Book(title, "Author", category));
    }

    private BookCopy copy(Book b, String barcode) {
        return copies.saveAndFlush(new BookCopy(b, barcode, null));
    }

    private BorrowRecord loan(BookCopy copy, User borrower, Instant at) {
        Instant due = at.plus(14, ChronoUnit.DAYS);
        return loans.saveAndFlush(new BorrowRecord(copy, borrower, librarian, null, at, due));
    }

    @Test
    void mostBorrowedTitleComesFirst() throws Exception {
        User student1 = auth.createUser(Role.STUDENT);
        User student2 = auth.createUser(Role.STUDENT);
        User student3 = auth.createUser(Role.STUDENT);

        Book popular = book("Popular Book");
        Book lessBorrowed = book("Less Borrowed");
        // One copy per loan to satisfy the open-loan-per-copy uniqueness constraint.
        BookCopy p1 = copy(popular, "POP-1");
        BookCopy p2 = copy(popular, "POP-2");
        BookCopy p3 = copy(popular, "POP-3");
        BookCopy less = copy(lessBorrowed, "LESS-1");

        Instant now = Instant.now();
        loan(p1, student1, now.minus(1, ChronoUnit.DAYS));
        loan(p2, student2, now.minus(2, ChronoUnit.DAYS));
        loan(p3, student3, now.minus(3, ChronoUnit.DAYS));
        loan(less, student1, now.minus(1, ChronoUnit.DAYS));

        mvc.perform(get("/api/v1/books/popular").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("Popular Book"))
                .andExpect(jsonPath("$[1].title").value("Less Borrowed"));
    }

    @Test
    void emptyListWhenNoBorrowsInRange() throws Exception {
        book("Never Borrowed");
        mvc.perform(get("/api/v1/books/popular").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void loansOlderThanDaysWindowAreExcluded() throws Exception {
        User borrower = auth.createUser(Role.STUDENT);
        Book recent = book("Recently Borrowed");
        Book old = book("Borrowed Long Ago");
        BookCopy recentCopy = copy(recent, "REC-1");
        BookCopy oldCopy = copy(old, "OLD-1");

        Instant now = Instant.now();
        loan(recentCopy, borrower, now.minus(5, ChronoUnit.DAYS));
        loan(oldCopy, borrower, now.minus(40, ChronoUnit.DAYS));

        mvc.perform(get("/api/v1/books/popular?days=30").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].title").value("Recently Borrowed"));
    }

    @Test
    void limitCapsThenumberOfResults() throws Exception {
        Instant now = Instant.now();
        for (int i = 1; i <= 5; i++) {
            User borrower = auth.createUser(Role.STUDENT);
            Book b = book("Book " + i);
            BookCopy c = copy(b, "LIM-" + i);
            loan(c, borrower, now.minus(1, ChronoUnit.DAYS));
        }

        mvc.perform(get("/api/v1/books/popular?limit=3").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3));
    }

    @Test
    void endpointIsAccessibleToAllAuthenticatedRoles() throws Exception {
        mvc.perform(get("/api/v1/books/popular").header("Authorization", auth.bearerFor(Role.LIBRARIAN)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/books/popular").header("Authorization", auth.bearerFor(Role.ADMIN)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/books/popular")).andExpect(status().isUnauthorized());
    }
}
