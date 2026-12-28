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
import com.chapelbook.fine.Fine;
import com.chapelbook.fine.FineRepository;
import com.chapelbook.support.PostgresTestContainerConfig;
import com.chapelbook.support.TestAuth;
import com.chapelbook.user.Role;
import com.chapelbook.user.User;
import java.math.BigDecimal;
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
 * "Can I borrow another book?": the student's own borrowing allowance. The answer must follow exactly the
 * rules the desk applies when a book is issued, under the configured policy of five books out at once and
 * borrowing blocked above 5.00 in unpaid fines.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestContainerConfig.class, TestAuth.class})
@Transactional
class BorrowingAllowanceIntegrationTest {

    private static final String PATH = "/api/v1/loans/mine/allowance";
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
    @Autowired
    private FineRepository fines;

    private Category category;
    private User student;
    private User otherStudent;
    private User librarianUser;
    private String studentToken;

    @BeforeEach
    void setUp() {
        category = categories.saveAndFlush(new Category("Allowance cat " + SEQ.incrementAndGet(), null));
        student = auth.createUser(Role.STUDENT);
        otherStudent = auth.createUser(Role.STUDENT);
        librarianUser = auth.createUser(Role.LIBRARIAN);
        studentToken = auth.bearer(student);
    }

    /** An open loan for this student, due {@code daysFromNow} from now (negative for an overdue one). */
    private BorrowRecord openLoan(User owner, long daysFromNow) {
        Book book = books.saveAndFlush(new Book("Allowance book " + SEQ.incrementAndGet(), "Author", category));
        BookCopy copy = copies.saveAndFlush(
                new BookCopy(book, "AL-" + SEQ.incrementAndGet() + "-" + System.nanoTime(), null));
        copy.setStatus(CopyStatus.ON_LOAN);
        copies.saveAndFlush(copy);
        Instant due = Instant.now().plus(daysFromNow, ChronoUnit.DAYS);
        return loans.saveAndFlush(
                new BorrowRecord(copy, owner, librarianUser, null, due.minus(14, ChronoUnit.DAYS), due));
    }

    /** An unpaid fine of this size, raised on a loan the student has already returned. */
    private void unpaidFine(User owner, String amount) {
        BorrowRecord loan = openLoan(owner, -20);
        loan.markReturned(Instant.now().minus(1, ChronoUnit.DAYS));
        loans.saveAndFlush(loan);
        fines.saveAndFlush(new Fine(loan, owner, new BigDecimal(amount)));
    }

    @Test
    void aStudentWithNothingOutMayBorrowTheFullAllowance() throws Exception {
        mvc.perform(get(PATH).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.onLoan").value(0))
                .andExpect(jsonPath("$.maxLoans").value(5))
                .andExpect(jsonPath("$.remaining").value(5))
                .andExpect(jsonPath("$.atLoanLimit").value(false))
                .andExpect(jsonPath("$.hasOverdueBook").value(false))
                .andExpect(jsonPath("$.unpaidFines").value(0))
                .andExpect(jsonPath("$.finesBlockedAbove").value(5.0))
                .andExpect(jsonPath("$.blockedByFines").value(false))
                .andExpect(jsonPath("$.canBorrow").value(true));
    }

    @Test
    void booksOutNowUseUpTheAllowance() throws Exception {
        openLoan(student, 7);
        openLoan(student, 9);

        mvc.perform(get(PATH).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.onLoan").value(2))
                .andExpect(jsonPath("$.remaining").value(3))
                .andExpect(jsonPath("$.atLoanLimit").value(false))
                .andExpect(jsonPath("$.canBorrow").value(true));
    }

    @Test
    void reachingTheLoanLimitStopsBorrowingUntilABookGoesBack() throws Exception {
        for (int i = 0; i < 5; i++) {
            openLoan(student, 7);
        }

        mvc.perform(get(PATH).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.onLoan").value(5))
                .andExpect(jsonPath("$.remaining").value(0))
                .andExpect(jsonPath("$.atLoanLimit").value(true))
                .andExpect(jsonPath("$.canBorrow").value(false));
    }

    @Test
    void aReturnedBookFreesItsSlotAgain() throws Exception {
        BorrowRecord returned = openLoan(student, 7);
        openLoan(student, 7);
        returned.markReturned(Instant.now());
        loans.saveAndFlush(returned);

        mvc.perform(get(PATH).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.onLoan").value(1))
                .andExpect(jsonPath("$.remaining").value(4))
                .andExpect(jsonPath("$.canBorrow").value(true));
    }

    @Test
    void anOverdueBookBlocksBorrowingEvenWithSlotsToSpare() throws Exception {
        openLoan(student, -2);

        mvc.perform(get(PATH).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remaining").value(4))
                .andExpect(jsonPath("$.atLoanLimit").value(false))
                .andExpect(jsonPath("$.hasOverdueBook").value(true))
                .andExpect(jsonPath("$.canBorrow").value(false));
    }

    @Test
    void finesBlockOnlyOnceTheyPassTheThreshold() throws Exception {
        unpaidFine(student, "5.00");

        mvc.perform(get(PATH).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unpaidFines").value(5.0))
                .andExpect(jsonPath("$.blockedByFines").value(false))
                .andExpect(jsonPath("$.canBorrow").value(true));

        unpaidFine(student, "0.50");

        mvc.perform(get(PATH).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unpaidFines").value(5.5))
                .andExpect(jsonPath("$.blockedByFines").value(true))
                .andExpect(jsonPath("$.canBorrow").value(false));
    }

    @Test
    void anotherStudentsLoansAndFinesDoNotCount() throws Exception {
        for (int i = 0; i < 5; i++) {
            openLoan(otherStudent, 7);
        }
        openLoan(otherStudent, -3);
        unpaidFine(otherStudent, "9.00");

        mvc.perform(get(PATH).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.onLoan").value(0))
                .andExpect(jsonPath("$.hasOverdueBook").value(false))
                .andExpect(jsonPath("$.unpaidFines").value(0))
                .andExpect(jsonPath("$.canBorrow").value(true));
    }

    @Test
    void onlyStudentsCanAskForTheirAllowance() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mvc.perform(get(PATH).header("Authorization", auth.bearer(librarianUser))).andExpect(status().isForbidden());
        mvc.perform(get(PATH).header("Authorization", auth.bearerFor(Role.ADMIN))).andExpect(status().isForbidden());
    }
}
