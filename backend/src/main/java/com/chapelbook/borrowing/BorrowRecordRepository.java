package com.chapelbook.borrowing;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BorrowRecordRepository extends JpaRepository<BorrowRecord, Long> {

    /** Loads the copy, its title and the student in the same query, so a page of loans is not one query per row. */
    @Override
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    Page<BorrowRecord> findAll(Pageable pageable);

    @Override
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    Optional<BorrowRecord> findById(Long id);

    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    Page<BorrowRecord> findByUserId(Long userId, Pageable pageable);

    /** Loans the student still has out. */
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    Page<BorrowRecord> findByUserIdAndReturnedAtIsNull(Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    Page<BorrowRecord> findByReturnedAtIsNull(Pageable pageable);

    long countByUserIdAndReturnedAtIsNull(Long userId);

    /** The open loan of a copy, if any (at most one, enforced by a partial unique index). */
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    Optional<BorrowRecord> findByCopyIdAndReturnedAtIsNull(Long copyId);

    /** One student's open loans that are past their due date. */
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    @Query("""
            select b from BorrowRecord b
            where b.user.id = :userId and b.returnedAt is null and b.dueAt < :now
            """)
    Page<BorrowRecord> findOverdueByUserId(@Param("userId") Long userId, @Param("now") Instant now, Pageable pageable);

    /** Open loans past their due date, oldest first: the librarian's overdue list. */
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    @Query("""
            select b from BorrowRecord b
            where b.returnedAt is null and b.dueAt < :now
            order by b.dueAt
            """)
    Page<BorrowRecord> findOverdue(@Param("now") Instant now, Pageable pageable);

    long countByReturnedAtIsNull();

    /**
     * Staff search over the student's name, the book's title and the copy barcode, case-insensitive and
     * matching anywhere in the value, across every loan whether it has been returned or not.
     */
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    @Query("""
            select b from BorrowRecord b
            where lower(b.user.fullName) like lower(concat('%', :search, '%'))
               or lower(b.copy.book.title) like lower(concat('%', :search, '%'))
               or lower(b.copy.barcode) like lower(concat('%', :search, '%'))
            """)
    Page<BorrowRecord> search(@Param("search") String search, Pageable pageable);

    /** The same search, narrowed to loans that have not been returned. */
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    @Query("""
            select b from BorrowRecord b
            where b.returnedAt is null
              and (lower(b.user.fullName) like lower(concat('%', :search, '%'))
                or lower(b.copy.book.title) like lower(concat('%', :search, '%'))
                or lower(b.copy.barcode) like lower(concat('%', :search, '%')))
            """)
    Page<BorrowRecord> searchActive(@Param("search") String search, Pageable pageable);

    /** The same search, narrowed to loans that are still out and past their due date. */
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    @Query("""
            select b from BorrowRecord b
            where b.returnedAt is null and b.dueAt < :now
              and (lower(b.user.fullName) like lower(concat('%', :search, '%'))
                or lower(b.copy.book.title) like lower(concat('%', :search, '%'))
                or lower(b.copy.barcode) like lower(concat('%', :search, '%')))
            """)
    Page<BorrowRecord> searchOverdue(@Param("search") String search, @Param("now") Instant now, Pageable pageable);

    /** Does the student currently have any copy of this title out on loan? */
    boolean existsByUserIdAndCopyBookIdAndReturnedAtIsNull(Long userId, Long bookId);

    /** Does the student have any loan past its due date that has not been returned? */
    boolean existsByUserIdAndReturnedAtIsNullAndDueAtBefore(Long userId, Instant now);

    List<BorrowRecord> findByUserIdAndReturnedAtIsNull(Long userId);

    /** The title a loan belongs to, read without loading the loan (so the title can be locked first). */
    @Query("select l.copy.book.id from BorrowRecord l where l.id = :id")
    Optional<Long> findBookId(@Param("id") Long id);

    /** How many times this reader has borrowed this title, returned loans included. */
    long countByUserIdAndCopyBookId(Long userId, Long bookId);

    /** This reader's most recent loan of this title, if they have ever borrowed it. */
    @EntityGraph(attributePaths = {"copy", "copy.book", "user"})
    Optional<BorrowRecord> findFirstByUserIdAndCopyBookIdOrderByBorrowedAtDescIdDesc(Long userId, Long bookId);

    /** How many copies of this title are out on loan right now. */
    long countByCopyBookIdAndReturnedAtIsNull(Long bookId);

    /** The open loans of every copy of this title, with the borrower, in one query. */
    @EntityGraph(attributePaths = {"copy", "user"})
    List<BorrowRecord> findByCopyBookIdAndReturnedAtIsNull(Long bookId);

    /**
     * The due dates of this title's open loans, soonest first: the order in which copies are expected back.
     * A student waiting at queue position N should get the Nth of these, give or take a late return.
     */
    @Query("""
            select b.dueAt from BorrowRecord b
            where b.returnedAt is null and b.copy.book.id = :bookId
            order by b.dueAt, b.id
            """)
    List<Instant> findOpenDueDatesForBook(@Param("bookId") Long bookId);

    /** The soonest due date among the open loans of this title's copies; empty when no copy is out. */
    @Query("select min(b.dueAt) from BorrowRecord b where b.returnedAt is null and b.copy.book.id = :bookId")
    Optional<Instant> findEarliestDueAtForBook(@Param("bookId") Long bookId);

    /** Book ids ranked by borrow count since {@code from}, most borrowed first. */
    @Query("""
            select br.copy.book.id from BorrowRecord br
            where br.borrowedAt >= :from
            group by br.copy.book.id
            order by count(br) desc, br.copy.book.id
            """)
    List<Long> findMostBorrowedBookIds(@Param("from") Instant from, Pageable pageable);
}
