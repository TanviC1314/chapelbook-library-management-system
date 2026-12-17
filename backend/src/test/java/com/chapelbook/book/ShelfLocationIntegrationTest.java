package com.chapelbook.book;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chapelbook.category.Category;
import com.chapelbook.category.CategoryRepository;
import com.chapelbook.support.PostgresTestContainerConfig;
import com.chapelbook.support.TestAuth;
import com.chapelbook.user.Role;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** GET /api/v1/books/{id}/shelf-locations: where a reader can walk to pick the title up. */
@SpringBootTest
@AutoConfigureMockMvc
@Import({PostgresTestContainerConfig.class, TestAuth.class})
@Transactional
class ShelfLocationIntegrationTest {

    private static final AtomicInteger SEQ = new AtomicInteger();

    @Autowired private MockMvc mvc;
    @Autowired private TestAuth auth;
    @Autowired private CategoryRepository categories;
    @Autowired private BookRepository books;
    @Autowired private BookCopyRepository copies;

    private Category category;
    private String student;
    private Book book;

    @BeforeEach
    void setUp() {
        int n = SEQ.incrementAndGet();
        category = categories.saveAndFlush(new Category("Shelf cat " + n, null));
        student = auth.bearer(auth.createUser(Role.STUDENT));
        book = books.saveAndFlush(new Book("Shelved Book " + n, "Author", category));
    }

    private BookCopy copy(String barcode, String shelfLocation, CopyStatus status) {
        BookCopy copy = new BookCopy(book, barcode + "-" + SEQ.incrementAndGet(), shelfLocation);
        copy.setStatus(status);
        return copies.saveAndFlush(copy);
    }

    @Test
    void groupsAvailableCopiesByShelfLocation() throws Exception {
        copy("SH-A", "A-12", CopyStatus.AVAILABLE);
        copy("SH-B", "A-12", CopyStatus.AVAILABLE);
        copy("SH-C", "B-03", CopyStatus.AVAILABLE);

        mvc.perform(get("/api/v1/books/" + book.getId() + "/shelf-locations").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].shelfLocation").value("A-12"))
                .andExpect(jsonPath("$[0].availableCopies").value(2))
                .andExpect(jsonPath("$[1].shelfLocation").value("B-03"))
                .andExpect(jsonPath("$[1].availableCopies").value(1));
    }

    @Test
    void copiesThatAreNotOnTheShelfAreLeftOut() throws Exception {
        copy("SH-LOAN", "C-01", CopyStatus.ON_LOAN);
        copy("SH-HELD", "C-02", CopyStatus.HELD);
        copy("SH-LOST", "C-03", CopyStatus.LOST);
        copy("SH-GONE", "C-04", CopyStatus.WITHDRAWN);
        copy("SH-FREE", "C-05", CopyStatus.AVAILABLE);

        mvc.perform(get("/api/v1/books/" + book.getId() + "/shelf-locations").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].shelfLocation").value("C-05"));
    }

    @Test
    void copiesWithNoRecordedLocationAreLeftOut() throws Exception {
        copy("SH-NULL", null, CopyStatus.AVAILABLE);

        mvc.perform(get("/api/v1/books/" + book.getId() + "/shelf-locations").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void copiesOfOtherTitlesAreNotCounted() throws Exception {
        Book other = books.saveAndFlush(new Book("Other Book " + SEQ.incrementAndGet(), "Author", category));
        copies.saveAndFlush(new BookCopy(other, "SH-OTHER-" + SEQ.incrementAndGet(), "Z-99"));
        copy("SH-MINE", "A-01", CopyStatus.AVAILABLE);

        mvc.perform(get("/api/v1/books/" + book.getId() + "/shelf-locations").header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].shelfLocation").value("A-01"));
    }

    @Test
    void unknownTitleIsNotFound() throws Exception {
        mvc.perform(get("/api/v1/books/999999/shelf-locations").header("Authorization", student))
                .andExpect(status().isNotFound());
    }

    @Test
    void everyAuthenticatedRoleMaySeeItAndAnonymousMayNot() throws Exception {
        String path = "/api/v1/books/" + book.getId() + "/shelf-locations";
        mvc.perform(get(path).header("Authorization", auth.bearerFor(Role.LIBRARIAN))).andExpect(status().isOk());
        mvc.perform(get(path).header("Authorization", auth.bearerFor(Role.ADMIN))).andExpect(status().isOk());
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
    }
}
