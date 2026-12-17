package com.chapelbook.book;

/** Where copies of a title sit on the shelves, and how many are there right now. */
public record ShelfLocationResponse(String shelfLocation, long availableCopies) {
}
