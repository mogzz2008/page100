# Requirements: Page 100 magazine (phase 1)

## Introduction
A browser teletext service that decodes real Level 1 pages and fills them with live, keyless data.

## Requirements

### Requirement 1: Authentic decoding
**User story:** As a teletext fan, I want pages to behave exactly like a broadcast decoder, so it feels resurrected rather than imitated.

#### Acceptance criteria
1. WHEN a row contains an alpha or mosaic colour code THEN the decoder SHALL apply it from the next cell (set-after).
2. WHEN a row contains New Background, Black Background, Conceal, Steady, Normal Height or Hold THEN the decoder SHALL apply it in the same cell (set-at).
3. WHEN a row contains a double-height character THEN the next row SHALL NOT be displayed.
4. WHEN mosaic mode is active THEN codes 0x40-0x5F SHALL blast through as alphanumerics.
5. WHEN Hold Mosaics is set THEN control cells SHALL repeat the last mosaic glyph.
6. The system SHALL use the English G0 national subset (0x23 = £, 0x5F = #).

### Requirement 2: Navigation
**User story:** As a viewer, I want to reach any page with three digits or a coloured key.

#### Acceptance criteria
1. WHEN the viewer types three digits THEN the header SHALL roll page numbers and land on the requested page.
2. WHEN the first digit is 0 or 9 THEN it SHALL be ignored (magazines are 1-8).
3. WHEN the viewer presses R, G, Y or C THEN the system SHALL follow the page's Fastext link of that colour.
4. WHEN a page has subpages THEN the system SHALL rotate them every 9 s unless HOLD is on.
5. WHEN a page number has no content THEN the system SHALL show a "not in transmission" page.
6. WHEN the viewer requests a new page before an old request finishes THEN only the newest request SHALL be shown.

### Requirement 3: Live data with honest fallback
**User story:** As a commuter, I want live subway and elevator status, and to know when data is stale.

#### Acceptance criteria
1. The subway board SHALL show one status per line group, the worst active alert winning.
2. The elevator page SHALL list current (not upcoming) outages, ADA-relevant first.
3. WHEN a feed fails or times out (6 s) THEN the page SHALL render from a recorded fixture AND show RECORDED FEED.
4. Feeds SHALL be refreshed at least every 5 minutes.
5. The weather page SHALL accept any city name via geocoding and show an error row when none is found.

### Requirement 4: Make your own page
**User story:** As a creator, I want to paint a teletext page and share it as a link.

#### Acceptance criteria
1. The editor SHALL insert real control codes (colours, mosaic colours, double height, flash, new background, conceal).
2. WHEN paint mode is on THEN clicking a sixel SHALL toggle that sixel.
3. The page SHALL be stored in the URL hash using the edit.tf format (7 bits x 1000 cells, base64url).
4. WHEN a link with a page hash is opened THEN the editor SHALL restore the page exactly.

### Requirement 5: Quality bar
1. Every page builder SHALL produce exactly 25 rows of 40 codes in 0-127.
2. The app SHALL have no horizontal overflow at 390 px wide.
3. The app SHALL respect prefers-reduced-motion for CRT effects.
