# Requirements: Page 100 phase 4, "is my station step-free?" and a screen you can hear (Kiro CLI)

Why: pages 310/320/321 list every broken lift in the city. A rider does not want the city; they want
*their* station, before they leave home. And Page 100 itself draws everything on a `<canvas>`, so a
blind or low-vision rider using a screen reader gets nothing but "Teletext screen". An accessibility
service that a screen reader cannot read is not finished. Phase 4 fixes both.

Written by us: this file. Kiro writes `design.md` and `tasks.md`, the new steering doc, hook and agent
(Requirement 4), and implements the tasks, one CLI session per group of tasks.

### Requirement 1: Page 330, station check
**User story:** As a rider who cannot use stairs, I want to type my station and see at a glance whether
every elevator and escalator there is working, and what to do if not.

#### Acceptance criteria
1. Page 330 SHALL prompt for a station name (like page 401 does for a city) and accept typed text,
   Enter to search, Backspace, and Esc to leave.
2. Matching SHALL be case-insensitive and forgiving of punctuation and the words "St"/"Street",
   "Av"/"Avenue" (e.g. "74 street broadway", "jackson hts", "herald sq"). WHEN several stations match,
   330 SHALL show a numbered "DID YOU MEAN" list and let the rider pick by number. WHEN none match,
   it SHALL say so and keep the prompt.
3. For the chosen station, 330 SHALL show a verdict line first (STEP-FREE NOW / LIFT OUT / NO LIFTS
   LISTED), then every elevator and escalator at that station from the ENE equipment feed: what it
   serves, ADA or not, and IN SERVICE, OUT (with expected return) or PLANNED CLOSURE (with dates),
   joined to the current and upcoming outage feeds by equipment number.
4. WHEN a lift at the station is out, 330 SHALL show the MTA's next accessible stations and its Fastext
   red key SHALL open page 320 on that station's detour subpage.
5. The last station checked SHALL be remembered on this device (localStorage, no account), so typing
   330 again shows it straight away; the index (100) SHALL gain a 330 row.
6. Long lists SHALL continue on subpages; everything stays inside 40x25, Fastext on row 24.
7. Offline, 330 SHALL use a recorded fixture and say RECORDED FEED.

### Requirement 2: A screen reader can read every page
**User story:** As a blind or low-vision rider, I want my screen reader to read the page that is on air.

#### Acceptance criteria
1. The app SHALL keep a visually hidden, `aria-live="polite"` text transcript of the page on air: rows
   1-24 decoded to plain text in reading order, trailing spaces trimmed, mosaic graphics omitted,
   double-height rows read once, concealed text omitted until revealed.
2. The transcript SHALL update when the page, subpage or reveal state changes, and SHALL NOT update for
   the header clock, the rolling search header or flash, so a screen reader is not flooded.
3. The canvas SHALL carry an `aria-label` naming the page on air ("Page 320, step-free detours, 1 of 21").
4. The transcript text SHALL come from a pure function of the page buffer (no DOM), with unit tests.
5. The page editor (700) is out of scope for live announcements but SHALL keep its current behaviour.

### Requirement 3: Tests
1. Unit tests for the station matcher, the 330 adapter (join of equipment + current + upcoming
   outages) and builder (40x25, Fastext, empty and no-match states), and the transcript function.
2. A fast-check property: FOR ANY page buffer, the transcript never contains a control code (0x00-0x1F)
   or a mosaic-only cell, and is at most 24 lines.
3. E2E checks: 330 search and pick work live and offline; the transcript region exists, has text for
   100 and 320, and does not change across a clock tick.

### Requirement 4: Kiro tooling for this phase
1. A new steering doc, `.kiro/steering/accessibility.md`, holding the accessibility rules above so every
   future session follows them.
2. A new hook that runs the transcript and station tests when `src/transcript.js`, `src/stations.js`,
   `src/app.js` or `index.html` is saved.
3. A second custom agent, `.kiro/agents/a11y-reviewer.json`, read-only on source (read + shell for tests),
   whose job is to review a finished phase against this spec and the steering doc and write its
   findings as new numbered tasks in `tasks.md`, which `teletext-editor` then implements.

### Requirement 5: Real data, honest fixtures
1. Field names SHALL come from the live ENE feeds, read through the `fetch` MCP server.
2. The 330 fixture SHALL be a trimmed copy of the live feeds for a handful of stations, including at
   least one with a lift out and one fully step-free.
