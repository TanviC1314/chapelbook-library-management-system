package com.chapelbook.borrowing;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chapelbook.book.Book;
import com.chapelbook.book.BookCopy;
import com.chapelbook.book.BookCopyRepository;
import com.chapelbook.book.BookRepository;
import com.chapelbook.book.CopyStatus;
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

/**
 * The fine a late loan has run up so far, while the book is still out. Nothing is charged until the book
 * comes back, so this is only an estimate shown to the borrower and the desk; the figures follow the
 * configured policy of 0.25 for each started day late, capped at 10.00 for one loan.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestContainerConfig.class, TestAuth.class})
@Transactional
class AccruedFineIntegrationTest {

    private static final AtomicInteger SEQ = new AtomicInteger();

    @Autowired
    private MockMvc mvc;
    @Autowired
    private TestAuth auth;
    @Autowired
    private CategoryRepository categories;
    @Autowired
    private BookRepository books;
    @Autowired
    private BookCopyRepository copies;
    @Autowired
    private BorrowRecordRepository loans;

    private Category category;
    private User student;
    private User librarianUser;
    private String studentToken;
    private String librarian;

    @BeforeEach
    void setUp() {
        category = categories.saveAndFlush(new Category("Accrued fine cat " + SEQ.incrementAndGet(), null));
        student = auth.createUser(Role.STUDENT);
        librarianUser = auth.createUser(Role.LIBRARIAN);
        studentToken = auth.bearer(student);
        librarian = auth.bearer(librarianUser);
    }

    /** A loan due {@code hoursFromNow} from now (negative for an overdue one), still out. */
    private BorrowRecord loan(long hoursFromNow) {
        Book book = books.saveAndFlush(new Book("Accrued book " + SEQ.incrementAndGet(), "Author", category));
        BookCopy copy = copies.saveAndFlush(
                new BookCopy(book, "AF-" + SEQ.incrementAndGet() + "-" + System.nanoTime(), null));
        copy.setStatus(CopyStatus.ON_LOAN);
        copies.saveAndFlush(copy);
        Instant due = Instant.now().plus(hoursFromNow, ChronoUnit.HOURS);
        return loans.saveAndFlush(
                new BorrowRecord(copy, student, librarianUser, null, due.minus(14, ChronoUnit.DAYS), due));
    }

    @Test
    void anOverdueLoanCarriesTheFineItHasRunUpSoFar() throws Exception {
        loan(-(3 * 24 + 1)); // three full days and one hour late: four started days

        mvc.perform(get("/api/v1/loans/mine").param("activeOnly", "true").header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].status").value("OVERDUE"))
                .andExpect(jsonPath("$.content[0].accruedFine").value(1.00))
                .andExpect(jsonPath("$.content[0].accruedFineCapped").value(false));
    }

    @Test
    void aLoanThatIsNotYetDueHasNoAccruedFine() throws Exception {
        loan(48);

        mvc.perform(get("/api/v1/loans/mine").param("activeOnly", "true").header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$.content[0].accruedFine").doesNotExist())
                .andExpect(jsonPath("$.content[0].accruedFineCapped").doesNotExist());
    }

    @Test
    void aVeryLateLoanStopsAtThePerLoanCapAndSaysSo() throws Exception {
        loan(-(90 * 24)); // ninety days late would be 22.50 without the cap

        mvc.perform(get("/api/v1/loans/mine").param("activeOnly", "true").header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].accruedFine").value(10.00))
                .andExpect(jsonPath("$.content[0].accruedFineCapped").value(true));
    }

    @Test
    void aReturnedLoanCarriesNoAccruedFine() throws Exception {
        BorrowRecord loan = loan(-(5 * 24));
        loan.markReturned(Instant.now());
        loans.saveAndFlush(loan);

        mvc.perform(get("/api/v1/loans/mine").header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].status").value("RETURNED"))
                .andExpect(jsonPath("$.content[0].accruedFine").doesNotExist());
    }

    @Test
    void theStaffOverdueViewCarriesTheSameFigure() throws Exception {
        loan(-(9 * 24 + 12)); // nine and a half days late: ten started days, 2.50

        mvc.perform(get("/api/v1/loans").param("scope", "OVERDUE").param("userId", String.valueOf(student.getId()))
                        .header("Authorization", librarian))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].accruedFine").value(2.50))
                .andExpect(jsonPath("$.content[0].accruedFineCapped").value(false));
    }

    @Test
    void theSingleLoanViewCarriesTheFigureTooAndStaysPrivateToTheBorrower() throws Exception {
        BorrowRecord loan = loan(-(24 + 6)); // a day and a quarter late: two started days, 0.50
        String stranger = auth.bearer(auth.createUser(Role.STUDENT));

        mvc.perform(get("/api/v1/loans/" + loan.getId()).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accruedFine").value(0.50));

        mvc.perform(get("/api/v1/loans/" + loan.getId()).header("Authorization", stranger))
                .andExpect(status().isNotFound());
    }
}
