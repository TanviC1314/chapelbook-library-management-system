package com.chapelbook.book;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chapelbook.borrowing.BorrowRecord;
import com.chapelbook.borrowing.BorrowRecordRepository;
import com.chapelbook.category.Category;
import com.chapelbook.category.CategoryRepository;
import com.chapelbook.reservation.ReservationService;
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
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * Who a copy is with, on the staff copies list: the student who has it out, or the student a held copy is
 * waiting for. The copy's own status decides which, so a row left behind by an earlier loan can never make
 * a book that is back on the shelf look as though somebody still has it.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestContainerConfig.class, TestAuth.class})
@Transactional
class CopyHolderIntegrationTest {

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
    private ReservationService reservationService;

    private Book book;
    private User student;
    private User librarianUser;
    private String librarian;
    private String tag;

    @BeforeEach
    void setUp() {
        tag = "ch" + SEQ.incrementAndGet() + "-" + System.nanoTime();
        Category category = categories.saveAndFlush(new Category("Holder cat " + tag, null));
        book = books.saveAndFlush(new Book("Holder book " + tag, "Author", category));
        student = auth.createUser(Role.STUDENT);
        librarianUser = auth.createUser(Role.LIBRARIAN);
        librarian = auth.bearer(librarianUser);
    }

    private BookCopy copyOnShelf(String barcode) {
        return copies.saveAndFlush(new BookCopy(book, barcode + "-" + tag, "Shelf A"));
    }

    /** Lends the copy to the student, due {@code hoursFromNow} from now (negative for a late loan). */
    private BorrowRecord lend(BookCopy copy, long hoursFromNow) {
        copy.setStatus(CopyStatus.ON_LOAN);
        copies.saveAndFlush(copy);
        Instant due = Instant.now().plus(hoursFromNow, ChronoUnit.HOURS);
        return loans.saveAndFlush(
                new BorrowRecord(copy, student, librarianUser, null, due.minus(14, ChronoUnit.DAYS), due));
    }

    private org.springframework.test.web.servlet.ResultActions listCopies(String token) throws Exception {
        return mvc.perform(get("/api/v1/books/" + book.getId() + "/copies").header("Authorization", token));
    }

    @Test
    void aCopyOnLoanNamesTheBorrowerAndWhenItIsDue() throws Exception {
        BookCopy copy = copyOnShelf("ON");
        BorrowRecord loan = lend(copy, 48);

        listCopies(librarian)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("ON_LOAN"))
                .andExpect(jsonPath("$[0].holder.kind").value("LOAN"))
                .andExpect(jsonPath("$[0].holder.userId").value(student.getId()))
                .andExpect(jsonPath("$[0].holder.userName").value(student.getFullName()))
                .andExpect(jsonPath("$[0].holder.userEmail").value(student.getEmail()))
                .andExpect(jsonPath("$[0].holder.until").exists())
                .andExpect(jsonPath("$[0].holder.since").exists())
                .andExpect(jsonPath("$[0].holder.overdue").value(false));

        org.assertj.core.api.Assertions.assertThat(loan.getDueAt()).isAfter(Instant.now());
    }

    @Test
    void aLateCopyIsMarkedOverdue() throws Exception {
        lend(copyOnShelf("LATE"), -(3 * 24));

        listCopies(librarian)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].holder.kind").value("LOAN"))
                .andExpect(jsonPath("$[0].holder.overdue").value(true));
    }

    @Test
    void aCopyOnTheShelfHasNoHolder() throws Exception {
        copyOnShelf("FREE");

        listCopies(librarian)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("AVAILABLE"))
                .andExpect(jsonPath("$[0].holder").doesNotExist());
    }

    @Test
    void aReturnedLoanLeavesTheCopyWithNobody() throws Exception {
        BookCopy copy = copyOnShelf("BACK");
        BorrowRecord loan = lend(copy, -24);
        loan.markReturned(Instant.now());
        loans.saveAndFlush(loan);
        copy.setStatus(CopyStatus.AVAILABLE);
        copies.saveAndFlush(copy);

        listCopies(librarian)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("AVAILABLE"))
                .andExpect(jsonPath("$[0].holder").doesNotExist());
    }

    @Test
    void aHeldCopyNamesTheStudentItIsWaitingForAndTheCollectionDeadline() throws Exception {
        User waiting = auth.createUser(Role.STUDENT);
        reservationService.reserve(waiting.getId(), book.getId());

        mvc.perform(post("/api/v1/books/" + book.getId() + "/copies").header("Authorization", librarian)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"barcode\":\"HELD-" + tag + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("HELD"))
                .andExpect(jsonPath("$.holder.kind").value("HOLD"))
                .andExpect(jsonPath("$.holder.userId").value(waiting.getId()));

        listCopies(librarian)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("HELD"))
                .andExpect(jsonPath("$[0].holder.kind").value("HOLD"))
                .andExpect(jsonPath("$[0].holder.userName").value(waiting.getFullName()))
                .andExpect(jsonPath("$[0].holder.userEmail").value(waiting.getEmail()))
                .andExpect(jsonPath("$[0].holder.until").exists())
                .andExpect(jsonPath("$[0].holder.overdue").value(false));
    }

    @Test
    void everyCopyGetsItsOwnHolder() throws Exception {
        lend(copyOnShelf("A-ONE"), 24);
        copyOnShelf("B-TWO");

        listCopies(librarian)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].holder.userId").value(student.getId()))
                .andExpect(jsonPath("$[1].holder").doesNotExist());
    }

    @Test
    void aStudentCannotReadWhoHasACopy() throws Exception {
        lend(copyOnShelf("PRIV"), 24);

        listCopies(auth.bearer(student)).andExpect(status().isForbidden());
    }
}
