# Requirements: Page 100 phase 2 (implemented with Kiro CLI)

### Requirement 1: Property-based tests for the decoder and hash
**User story:** As a maintainer, I want generated pages to prove the decoder and hash can never break.

#### Acceptance criteria
1. FOR ANY 25x40 page of codes 0-127, `decodePageHash(encodePage(p))` SHALL equal p.
2. FOR ANY row, `decodeRow` SHALL return 40 cells with fg/bg in 0-7.
3. FOR ANY text, every code from `textToCodes` SHALL be in 0x20-0x7F.
4. FOR ANY 6-bit pattern, `sixelBits(sixelCode(bits))` SHALL equal bits.

### Requirement 2: Page 666, the Kiroween ghost story
**User story:** As a viewer on Halloween night, I want a haunted page that uses every attribute.

#### Acceptance criteria
1. Page 666 SHALL have at least 4 subpages that tell a short ghost story about the last teletext engineer.
2. It SHALL use flash, conceal (a secret revealed with ?), separated mosaics and hold mosaics.
3. The index SHALL NOT list it (an easter egg), but page 888 SHALL hint at it with concealed text.

### Requirement 3: Subtitles page 801
1. Page 801 SHALL show a live "subtitle" ticker of the latest Hacker News headlines in boxed black-background text.
2. The index page 100 SHALL list 801.

_Amended after the Kiro run: the original text said "HN comment titles", but `data.js` only has story endpoints (no comment feed), so Kiro used story headlines and said so in its summary; the requirement now matches what shipped._
