# PS-18 acceptance criteria

Source: taken from the ticket as written.

## Acceptance Criteria

- AC1: The drawn length of the centre line follows the scroll position through the timeline section, forwards and backwards.
- AC2: Each role node lights up when the drawn line reaches it.
- AC3: The line's gradient moves from the early-career colour at the oldest entry to the current colour at the newest.
- AC4: Loading the page at #timeline shows the line fully drawn with every node lit.
- AC5: Every main section has a stable id (for example #work, #timeline, #contact).
- AC6: Opening the page with a section hash scrolls to that section and shows its act in the final state, with no partial animation.
- AC7: Opening a section hash skips Act 1.
- AC8: The browser back and forward buttons keep working with native scroll; no scroll is hijacked.
- AC9: The constellation is visible behind every section.
- AC10: The constellation drifts while the visitor scrolls or moves the pointer and eases to rest within about 2 s after input stops.
- AC11: On a desktop pointer device the constellation shifts by a few pixels with pointer movement.
- AC12: On a touch device there is no pointer parallax.
- AC13: Each section plays a fade-and-rise reveal the first time it enters the viewport.
- AC14: Section content is present and readable in the HTML before its reveal plays.
- AC15: Each section title shows its own gradient accent.
