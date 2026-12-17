package com.chapelbook.book;

/** One row of "how many copies of this book are available at this shelf location", from a grouped query. */
public interface ShelfLocationCount {

    String getShelfLocation();

    long getAvailableCopies();
}
