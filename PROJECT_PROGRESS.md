# Project Progress

Ticked items are committed, compile and pass their relevant checks. Work pauses for review at
the end of each phase.

## Phase 1 – Project structure and database design
- [x] Initialize repository and add README
- [x] Configure Spring Boot and Maven
- [x] Add feature-based package structure
- [x] Configure PostgreSQL with Docker Compose
- [x] Add Flyway and Testcontainers setup
- [x] Document the database design and ER diagram
- [x] Schema: users, categories, books and copies
- [x] Schema: reservations, borrowing and fines
- [x] Schema: seats and seat bookings

## Phase 2 – Entities, repositories and authentication
- [x] Entities and repositories
- [x] Registration and login with JWT
- [x] Role-based access control
- [x] Authentication tests

## Phase 3 – Books, search and reservations
- [x] Book and copy management
- [x] Catalogue search and availability
- [x] Reservation and cancellation

## Phase 4 – Borrowing, returns, fines and seats
- [x] Issue and return books
- [x] Fines
- [x] Seat booking

## Phase 5 – Admin dashboard and statistics
- [x] User management
- [x] Library statistics

## Phase 6 – Frontend
- [x] Setup, authentication pages and layout
- [x] Student portal
- [x] Librarian portal
- [x] Admin portal

## Phase 7 – Quality and delivery
- [x] OpenAPI documentation
- [x] Dockerfiles and full-stack Compose
- [x] GitHub Actions CI
- [x] Final README and deployment instructions

## Daily improvements
Small follow-up features, one or two commits each.

- [x] 2026-11-25 Highlight loans due within two days on My borrowings
- [x] 2026-11-26 "Clear filters" button on the catalogue
- [x] 2026-11-26 Copy a barcode from the librarian copies table
- [x] 2026-11-26 Checkmark flash on successful clipboard copy
- [x] 2026-11-27 Unpaid-fines badge in the student nav
- [x] 2026-11-28 Staff loans page with "Overdue only" chip
- [x] 2026-11-29 CSV export button on the admin circulation report (downloads daily loans data)
- [x] 2026-11-30 Backend GET /api/v1/books/popular endpoint (top N titles by borrow count, configurable window, with 5 integration tests)
- [x] 2026-12-01 Keyboard shortcut: press / to focus the return barcode field on the desk page (useFocusShortcut hook, 5 unit tests)
- [x] 2026-12-02 "Ready to collect" card on the librarian dashboard listing reservations waiting for collection (student, barcode, deadline, inline retry, 4 new tests)
- [x] 2026-12-03 "Popular this month" card on the student dashboard (top 5 books from real API, availability pill, links to detail pages, 4 new tests)
- [x] 2026-12-04 On-loan notice on book detail page: replace the reserve button with a notice and a link to My borrowings when the student already has a copy on loan (2 new tests)
- [x] 2026-12-05 "More in this category" card on the book detail page: up to 4 other titles with availability and a "See all" link to the filtered catalogue (real API, 4 new tests)
- [x] 2026-12-06 Page name in the browser tab title ("My fines · ChapelBook") via usePageTitle in PageHeader, 2 new tests
- [x] 2026-12-07 "Free seats only" and "With a power socket" filters on the study seats page (2 new tests)
- [x] 2026-12-08 "Add to calendar" on My borrowings: download a loan's due date as an .ics file with a day-before reminder (4 new tests)
- [x] 2026-12-09 Renewals left on My borrowings: Renew button shows remaining count and is disabled when exhausted (backend renewalsLeft field, 3 new tests)
- [x] 2026-12-10 Author name on book detail page is a link to the catalogue pre-filtered by that author (PageHeader subtitle widened to ReactNode, 2 new tests)
- [x] 2026-12-12 Active loan and overdue status on the desk issue card: loan count in grey, amber warning with overdue count when any are late (4 new tests)
- [x] 2026-12-12 "Renew all eligible" button on My borrowings: batch-renews all ACTIVE loans with renewals left in one click, shows a summary toast, 4 new tests
- [x] 2026-12-13 Search fines by student name on the staff fines page: debounced search box backed by a new GET /api/v1/fines search param, combinable with the status filter, 3 new backend tests and 2 new frontend tests
- [x] 2026-12-14 "Add to calendar" on My study seats: download an upcoming seat booking as a timed .ics file (new seatBookingCalendar helper reusing the existing calendar module, 4 new tests)
- [x] 2026-12-15 Unpaid fines on the issue desk: the chosen student's balance is shown under their loan count, red with the threshold when borrowing is blocked, backed by a new staff GET /api/v1/fines/balance endpoint (4 backend and 4 frontend tests)
- [x] 2026-12-17 Where to find a book on the shelves: the availability card on a book's page names the shelf locations of the copies that are on the shelf, with a count for each, backed by a new GET /api/v1/books/{id}/shelf-locations endpoint (6 backend and 10 frontend tests)
- [x] 2026-12-18 When a borrowed book is due back: a title whose copies are all out now says when the first one is due (and says so plainly when that copy is already overdue), backed by a new GET /api/v1/books/{id}/next-return endpoint (7 backend and 9 frontend tests)
- [x] 2026-12-19 Have I read this before: a book's availability card reminds a signed-in student that they have borrowed the title before, counting repeat loans and naming the date they returned it, backed by a new student-only GET /api/v1/books/{id}/my-history endpoint scoped to the caller's own loans (8 backend and 12 frontend tests)
- [x] 2026-12-20 What a late book is costing so far: an overdue loan now carries accruedFine (the fine owed if the book came back now) and accruedFineCapped, shown as a plain red notice on My borrowings and on the staff loans view, with nothing charged until the book is returned (6 backend and 6 frontend tests)
- [x] 2026-12-22 Copy-email button in the admin users table: reuses CopyButton alongside each email address (1 new test)
- [x] 2026-12-22 Press / to focus the catalogue search: reuses useFocusShortcut hook so / jumps to the search field when no other input is focused (1 new test)
- [x] 2026-12-22 Result count above the catalogue grid: "N books found" label with aria-live appears above results as soon as the query resolves (1 new test)
- [x] 2026-12-24 Copy ISBN button on the book detail page: reuses CopyButton next to the ISBN field so the number is one click away (1 new test)
- [x] 2026-12-24 Press / to focus search on the manage books page: same useFocusShortcut hook as the catalogue, now also wired to the librarian book search (1 new test)
- [x] 2026-12-28 "Can I borrow another book?" on My borrowings: a line above the list says how many books are out of the allowance and, in amber, why another cannot be taken out — the loan limit reached, an overdue book, or unpaid fines over the threshold — naming every rule in the way rather than only the first. The verdict comes from a new `GET /api/v1/loans/mine/allowance`, which asks exactly the three questions the desk asks when a copy is issued, takes the account from the bearer token and is STUDENT-only, so the page can never disagree with the desk and no caller can read another student's position; it ignores any particular title, which the book's own page already covers. The notice shows nothing while loading or if the request fails, and renewing refetches it since a new due date can clear an overdue book (8 backend and 12 frontend tests, README endpoint table updated)
- [x] 2026-12-29 Find a loan by student, title or barcode: the staff loans page gets a debounced search box beside the "Overdue only" chip, so a librarian can answer "who has this out?" without knowing a user id. It is backed by a new `search` parameter on `GET /api/v1/loans` that matches the borrower's name, the book's title or the copy barcode, case-insensitively and anywhere in the value, combines with scope=ALL/ACTIVE/OVERDUE and stays staff-only. The term lives in the address, so a search can be bookmarked and survives the chip, and an unmatched search says so instead of claiming nothing is on loan. Found and fixed along the way: `GET /api/v1/loans` with a `userId` and `scope=OVERDUE` returned every loan that student still had out rather than only the late ones, which made the issue desk warn about any student with a book out (6 backend and 3 frontend tests, README endpoint table updated)
- [x] 2026-12-30 Chasing overdue books: with the "Overdue only" filter on, the staff loans page offers the whole overdue list as a CSV (student, email, book, barcode, due date, days late and the fine run up so far), read straight from the API a full page at a time so the file holds every match rather than the fifteen rows on screen, keeping whatever search is in the box; amounts are plain numbers so a spreadsheet adds them up, names with a comma or a quote are escaped as RFC 4180 asks, and a failed export says so and leaves the list alone. Each overdue row also shows the borrower as a mailto link, backed by a new `userEmail` field on a loan, which only the borrower and staff can ever read. Found and fixed along the way: a dialog moved focus to its first control from an effect keyed on `onClose`, which callers pass as a fresh arrow function, so any re-render while someone was typing pulled the caret out of the field and dropped characters (3 backend and 13 frontend tests)
- [x] 2026-12-31 Who has this copy: the librarian copies page gains a "With" column, so "who has this one out?" is answered in the row instead of on the loans page. A copy that is out names the borrower, their email as a mailto link and the due date with how long is left, red once it is late; a held copy names the student it is waiting for and the collection deadline; a copy on the shelf stays blank. It is backed by a new `holder` field on each copy from `GET /api/v1/books/{id}/copies`, which carries the student, their address, when the loan or hold started and when it runs to. The copy's own status decides which record is believed, both in the service and in the page, so a loan row left behind by an earlier borrowing can never make a book that is back on the shelf look as though somebody still has it, and the lookups run once per title rather than once per copy. The copies endpoints were already staff-only, which the new tests pin down, so no name or address is exposed that a caller could not already read on the loans page (7 backend and 14 frontend tests, README endpoint table updated)
- [x] 2026-12-31 Three small reach-for-it touches on the staff loans view: a copy-email button on each overdue row, `/` to focus the loan search box (the same `useFocusShortcut` hook as the catalogue) and a copy-barcode button on every loan row (4 new frontend tests)
- [x] 2027-01-01 How long will I wait: a PENDING reservation on My reservations now says when the copy coming to that student is due back, not only where they sit in the queue. It is backed by a new `expectedAvailableAt` field on a reservation, read as the Nth soonest due date among the title's open loans where N is the queue position, so the estimate follows the queue: when somebody ahead cancels, the waiting student's date moves forward with them. The field is null when fewer copies are out than there are students ahead, and absent on READY or finished reservations, where the question does not arise; the page then keeps the queue line alone rather than guessing. A copy that is already overdue is named as overdue instead of showing a date that has gone, and the due dates are cached per title while a page of reservations is built so a list asks the database once per book rather than once per row (8 backend and 3 frontend tests)
