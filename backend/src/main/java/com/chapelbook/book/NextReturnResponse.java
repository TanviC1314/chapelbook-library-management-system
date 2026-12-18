package com.chapelbook.book;

import java.time.Instant;

/**
 * When a title that is out can be expected back: the soonest due date among the copies on loan.
 * {@code dueAt} is null when no copy is out. {@code overdue} says that date has already passed,
 * so the copy is late and the wait cannot be promised.
 */
public record NextReturnResponse(Instant dueAt, long copiesOnLoan, boolean overdue) {

    static NextReturnResponse nothingOut() {
        return new NextReturnResponse(null, 0, false);
    }
}
