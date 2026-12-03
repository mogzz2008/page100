# Tasks: Page 100 phase 4 — station check and screen-reader transcripts

Each task is self-contained and verifiable. Run `node --test tests/*.test.js` after each one.
Requirement numbers refer to `requirements.md`. Design section numbers refer to `design.md`.
Tasks are grouped into six sessions; each session can be built and committed independently.
Session K must be completed first so the steering document and save hook are active while all
subsequent code is written.

---

## Session K — Kiro tooling (do this first)

- [x] **Task E1 — `.kiro/steering/accessibility.md`** *(Req 4.1 / Design §13.1)*
  Create `.kiro/steering/accessibility.md` with frontmatter `inclusion: always`. Content:
  - Canvas MUST carry `aria-label` naming the page on air (page number, title, subpage count).
  - App MUST keep `role="region"` `aria-live="polite"` region updated on every navigation.
  - Transcript MUST exclude row 0, row 24, mosaic cells, and concealed text (unless revealed).
  - Double-height continuation rows MUST be skipped (read the content row once only).
  - Transcript MUST NOT update on flash ticks or clock ticks.
  - Transcript logic MUST live in `src/transcript.js` (pure, no DOM) and be unit-tested.
  - Page 700 (editor) is out of scope for live announcements.
  - Every interactive prompt page MUST display a plain-text description of the expected input
    so a screen reader announces what the user should type.
  *Test:* No code test; verified by review. Steering file must be loadable as a resource.

- [x] **Task E2 — `.kiro/hooks/a11y-on-save.json`** *(Req 4.2 / Design §13.2)*
  Create `.kiro/hooks/a11y-on-save.json`:
  ```json
  {
    "version": "v1",
    "hooks": [
      {
        "name": "Accessibility tests on save",
        "trigger": "PostFileSave",
        "matcher": "(src/transcript\\.js|src/stations\\.js|src/app\\.js|index\\.html)$",
        "action": {
          "type": "command",
          "command": "node --test tests/teletext.test.js tests/pages.test.js tests/property.test.js"
        }
      }
    ]
  }
  ```
  *Test:* Save `src/transcript.js` after Task A3 and confirm the hook fires (output visible
  in the CLI). No separate automated test for the hook itself.

- [x] **Task E3 — `.kiro/agents/a11y-reviewer.json`** *(Req 4.3 / Design §13.3)*
  Create `.kiro/agents/a11y-reviewer.json`:
  ```json
  {
    "name": "a11y-reviewer",
    "description": "Reviews a finished phase against the accessibility spec and appends tasks",
    "prompt": "You are a read-only accessibility auditor for Page 100. Your job:\n1. Read src/transcript.js, src/app.js, and index.html.\n2. Run: node --test tests/*.test.js\n3. Compare the results against .kiro/steering/accessibility.md and .kiro/specs/page100-phase4/requirements.md.\n4. For every gap or failure, write a numbered task (with acceptance criteria and test) under a new section '## Session R — Review findings' in .kiro/specs/page100-phase4/tasks.md.\nYou may only write to tasks.md. Do not modify source files.",
    "tools": ["read", "shell", "write"],
    "resources": [
      "file://.kiro/steering/accessibility.md",
      "file://.kiro/specs/page100-phase4/requirements.md"
    ]
  }
  ```
  Note: `write` is listed because the agent must append to `tasks.md`. Restrict by convention
  (the agent prompt says "only write to tasks.md"); the tool permission is the minimum needed.
  *Test:* The agent JSON must be valid JSON. No automated test.

---

## Session A — Pure functions: matcher, adapter, transcript

- [x] **Task A1 — `normaliseStation` and `matchStation` in `src/stations.js`** *(Req 1.2 / Design §3)*
  Export two new functions from `src/stations.js`:
  - `normaliseStation(s)`: lower-cases; expands St→street, Av→avenue, Blvd→boulevard,
    Pkwy→parkway, Sq→square, Rd→road, Pl→place; strips `-/.,'()`; collapses whitespace.
  - `matchStation(query, equipmentsRaw)`: builds unique active-station names from
    `equipmentsRaw` (filter `isactive === "Y"`), normalises query and candidates, runs
    stage-1 token-subset match then stage-2 substring fallback, returns array of station
    name strings sorted by closeness (fewest extra tokens first).
  - Both functions are pure; no fetch, no DOM.
  *Test (write first):* `tests/data.test.js` —
    - `normaliseStation('74 Street Broadway')` → `'74 street broadway'`
    - `normaliseStation('Herald Sq')` → `'herald square'`
    - `normaliseStation('W 4 St-Wash Sq')` → `'w 4 street wash square'`
    - `normaliseStation('Jackson Hts-Roosevelt Av')` → `'jackson hts roosevelt avenue'`
    - `matchStation('jackson hts', eq)` → array containing `'Jackson Hts-Roosevelt Av'`
    - `matchStation('herald sq', eq)` → array containing `'34 St-Herald Sq'`
    - `matchStation('74 street broadway', eq)` → array containing `'74 St-Broadway'`
    - `matchStation('xyz notastation', eq)` → `[]`
    - `matchStation('', eq)` → `[]`
    - `matchStation(query, [])` → `[]`

- [x] **Task A2 — `stationStatus` adapter in `src/data.js`** *(Req 1.3 / Design §4)*
  Export `stationStatus(stationName, eneRaw, equipmentsRaw)` from `src/data.js`.
  - Collects equipment records for `stationName` where `isactive === "Y"`.
  - Builds outage index from ENE feed keyed by `equipment`.
  - For each equipment record, determines status: `"OUT"` (any `isupcomingoutage=N` entry),
    `"PLANNED"` (any `isupcomingoutage=Y` entry, soonest first), or `"OK"`.
  - Computes verdict: `"NO LIFTS LISTED"` (empty), `"LIFT OUT"` (any ADA elevator OUT),
    `"STEP-FREE NOW"` (all ADA elevators OK or PLANNED only).
  - Returns `{ stationName, equipments[], verdict, detourSubpageIndex }` where
    `detourSubpageIndex` is computed by calling `elevatorDetours(eneRaw, equipmentsRaw)` and
    finding the first detour for this station.
  - Sort order: ADA elevators first, then non-ADA elevators, then escalators; within each
    group sort by `equipmentno`.
  *Test (write first):* `tests/data.test.js` —
    - With OUT fixture: `stationStatus('34 St-Penn Station', ene, eq)` → verdict `'LIFT OUT'`,
      at least one equipment with `status === 'OUT'`.
    - With PLANNED fixture: `stationStatus('Jackson Hts-Roosevelt Av', ene, eq)` → verdict
      `'STEP-FREE NOW'` (no current ADA outage), equipment has `status === 'PLANNED'`.
    - With step-free fixture: `stationStatus('1 Av', ene, eq)` → verdict `'STEP-FREE NOW'`,
      all equipment `status === 'OK'`.
    - `stationStatus('nonexistent', ene, eq)` → `{ verdict: 'NO LIFTS LISTED', equipments: [] }`.
    - `stationStatus('1 Av', [], eq)` → all equipment `status === 'OK'`.

- [x] **Task A3 — `src/transcript.js` module** *(Req 2.1–2.4 / Design §9)*
  Create `src/transcript.js` exporting `pageTranscript(page, { reveal = false } = {})`.
  - Calls `decodePage(page)` from `teletext.js`.
  - Skips row 0 (header) and row 24 (Fastext).
  - Skips rows with `row[0].hidden === true` (DH continuation).
  - Per cell: skip if `cell.mosaic || cell.heldGlyph`; skip if `cell.conceal && !reveal`;
    output space if `cell.ch === 0x20 || cell.ch < 0x20`; else `codeToChar(cell.ch)`.
  - Trims trailing spaces per row; discards empty rows; joins with `\n`.
  - Is a pure ES module; no DOM imports.
  *Test (write first):* `tests/teletext.test.js` or new `tests/transcript.test.js` —
    - `pageTranscript(blankPage())` → `''`.
    - `pageTranscript(indexPage())` → contains `'NEWS'`, no char with codepoint < 0x20.
    - Page with concealed text: `reveal=false` → cell absent; `reveal=true` → present.
    - Page with double-height row: transcript contains the text once, not twice.
    - Page with mosaic cells: no mosaic glyph character appears.
    - Two calls with same page return identical strings (pure/deterministic).

- [x] **Task A4 — Property test: transcript invariants** *(Req 3.2 / Design §14.4)*
  In `tests/property.test.js`, add:
  ```
  FOR ANY 25×40 page buffer (fc.array(fc.array(fc.integer({min:0,max:0x7f}), {minLength:40,maxLength:40}), {minLength:25,maxLength:25})):
    t = pageTranscript(page)
    ASSERT every char has codePoint >= 0x20
    ASSERT t.split('\n').length <= 23
  ```
  *Proves:* Req 3.2 — transcript never leaks control codes, never exceeds 24 lines.

- [x] **Task A5 — `fixtures/station-check.json`** *(Req 5.1, 5.2 / Design §15)*
  Create `fixtures/station-check.json` as `{ "ene": [...], "eq": [...] }`.
  All field values are verbatim from the live feed read on 2026-12-03; no dates or values
  are fabricated.

  **`eq` array — 6 records covering 3 stations:**
  - "34 St-Penn Station": EL226 ("Uptown C/E to mezzanine") and EL228 ("Mezzanine to
    downtown C/E"). Both ADA=Y, isactive=Y, equipmenttype=EL.
  - "1 Av": EL292 ("Street to 8 Av-bound platform") and EL293 ("Street to Brooklyn-bound
    platform"). Both ADA=Y, isactive=Y, equipmenttype=EL.
  - "Jackson Hts-Roosevelt Av": EL421 ("Manhattan-bound E/F/M/R to E/F/M/R/7 mezzanines")
    and EL422 ("Mezzanine to Queens-bound E/F/M/R"). Both ADA=Y, isactive=Y, equipmenttype=EL.
  Trim every record to only the fields `stationStatus` and `matchStation` use:
  `station`, `equipmentno`, `equipmenttype`, `serving`, `ADA`, `isactive`,
  `shortdescription`, `alternativeroute`, `nextadanorth`, `nextadasouth`.

  **`ene` array — 8 records:**
  - EL228 current (N): outagedate `"12/03/2026 08:24:00 AM"`, ERT `"12/03/2026 11:00:00 PM"`,
    reason `"Under Investigation"`, isupcomingoutage `"N"`.
  - EL226 current (N): outagedate `"11/25/2026 06:21:00 AM"`, ERT `"12/04/2026 11:00:00 PM"`,
    reason `"Repair"`, isupcomingoutage `"N"`.
  - EL228 planned (Y): outagedate `"12/10/2026 03:00:00 AM"`, ERT `"12/10/2026 06:00:00 AM"`,
    reason `"Maintenance"`, isupcomingoutage `"Y"`.
  - EL226 planned (Y): outagedate `"12/10/2026 11:30:00 PM"`, ERT `"12/11/2026 01:00:00 AM"`,
    reason `"Maintenance"`, isupcomingoutage `"Y"`.
  - EL421 planned (Y): outagedate `"12/21/2026 10:00:00 PM"`, ERT `"12/22/2026 06:00:00 AM"`,
    reason `"Maintenance"`, isupcomingoutage `"Y"`.
  - EL422 planned (Y): outagedate `"12/21/2026 10:00:00 PM"`, ERT `"12/22/2026 06:00:00 AM"`,
    reason `"Maintenance"`, isupcomingoutage `"Y"`.
  - EL421 planned (Y): outagedate `"01/22/2027 10:00:00 PM"`, ERT `"01/23/2027 06:00:00 AM"`,
    reason `"Maintenance"`, isupcomingoutage `"Y"`.
  - EL422 planned (Y): outagedate `"01/22/2027 10:00:00 PM"`, ERT `"01/23/2027 06:00:00 AM"`,
    reason `"Maintenance"`, isupcomingoutage `"Y"`.
  No records for EL292 or EL293 (1 Av is step-free).
  Trim every ENE record to: `station`, `equipment`, `equipmenttype`, `serving`, `ADA`,
  `outagedate`, `estimatedreturntoservice`, `reason`, `isupcomingoutage`.

  *Test:* Task A2's tests load this fixture without throwing; `stationStatus('34 St-Penn Station', ene, eq)`
  returns verdict `'LIFT OUT'`; `stationStatus('1 Av', ene, eq)` returns verdict `'STEP-FREE NOW'`;
  `stationStatus('Jackson Hts-Roosevelt Av', ene, eq)` returns verdict `'STEP-FREE NOW'` with
  at least one equipment having `status === 'PLANNED'`.

---

## Session B — Page builders: 330 pages

- [x] **Task B1 — `stationCheckPage(query, error, lastStation)` in `src/pages.js`** *(Req 1.1 / Design §5.1)*
  Export a pure function returning one 25×40 buffer (prompt page).
  - Masthead `STATION CHECK` (cyan/blue, double-height).
  - Row 4: `TYPE YOUR STATION + ENTER` (white).
  - Row 5: examples hint (cyan).
  - Row 7: prompt band `> <query>■` (yellow on blue, 36 cols).
  - Row 9: error (red) — only when `error` is non-empty.
  - Row 11: `LAST CHECKED: <lastStation>` (green) — only when `lastStation` is non-empty.
  - Fastext `[ELEVATORS 310, DETOURS 320, SUBWAY 300, INDEX 100]`.
  *Test:* `tests/pages.test.js` —
    - `stationCheckPage('', '', '')` → valid 40×25, row 24 Fastext links present.
    - `stationCheckPage('', 'NO MATCH FOR "XYZ"', '')` → row 9 contains error text.
    - `stationCheckPage('', '', 'Atlantic Av-Barclays Ctr')` → row 11 contains station name.
    - `stationCheckPage('herald', '', '')` → row 7 prompt contains `'herald'`.

- [x] **Task B2 — `didYouMeanPage(candidates)` in `src/pages.js`** *(Req 1.2 / Design §5.2)*
  Export a pure function. Up to 8 candidates shown as numbered list (rows 5–12).
  - Masthead `STATION CHECK` (cyan/blue).
  - Row 4: `DID YOU MEAN:` (yellow).
  - Rows 5–12: `1. <name>`, `2. <name>`, etc. (white).
  - Row 14: `PRESS 1-8 TO SELECT` (cyan).
  - Fastext `[ELEVATORS 310, DETOURS 320, SUBWAY 300, INDEX 100]`.
  *Test:* `tests/pages.test.js` —
    - `didYouMeanPage(['A', 'B', 'C'])` → valid 40×25, 3 items numbered.
    - `didYouMeanPage([...8 items])` → 8 items on rows 5–12.
    - `didYouMeanPage([])` → valid 40×25, no crash.

- [x] **Task B3 — `stationResultPages(result, live)` in `src/pages.js`** *(Req 1.3–1.6 / Design §5.3–5.5)*
  Export a pure function returning an array of 25×40 buffers (one per subpage).
  - Masthead `STATION CHECK` with station name right-aligned (truncated to 14 chars).
  - Row 4: verdict band (green for STEP-FREE NOW, red for LIFT OUT, cyan for NO LIFTS LISTED).
  - Rows 6–20: equipment entries, 4 rows each (heading, serving, status, blank).
    Each heading: `LIFT`/`ESC` prefix, `shortdescription` (fit 24), `ADA/   ` (4 cols).
    Status line: `IN SERVICE` (green), `OUT: <reason>. BACK <shortDate>` (red), or
    `PLANNED <shortDate(outage.outagedate)>` (magenta).
  - Continuation subpages when >3 equipments: `...CONTINUED` on row 5.
  - Row 22: first OUT elevator's first alt-route line (cyan) or empty.
  - Row 23: footer.
  - Row 24: Fastext — `[DETOUR 320, PLANNED 321, ELEVATORS 310, INDEX 100]` with
    `links[0] = ['DETOUR', 320, detourSubpageIndex]` when LIFT OUT; otherwise
    `[ELEVATORS 310, PLANNED 321, SUBWAY 300, INDEX 100]`.
  - NO LIFTS state: row 6 contains `NO ELEVATOR DATA FOR THIS STATION.`
  *Test:* `tests/pages.test.js` —
    - OUT fixture → first subpage row 4 is a red band; `page.links[0][1] === 320`,
      `page.links[0][2] === <number>` (detourSubpageIndex).
    - STEP-FREE fixture → row 4 is a green band; `page.links[0][1] === 310`.
    - NO LIFTS fixture → row 6 contains `'NO ELEVATOR DATA'`.
    - 4+ equipment entries → ≥2 subpages; second subpage has `...CONTINUED`.
    - All returned buffers are valid 40×25.

- [x] **Task B4 — Index page addition** *(Req 1.5 / Design §8.4)*
  In `src/pages.js` `indexPage()`, add a row for page 330 (`STATION CHECK`,
  `Is my stop step-free?`, cyan) after the row for page 310.
  *Test:* `tests/pages.test.js` — `indexPage()` valid 40×25; row containing `'330'` exists.

- [x] **Task B5 — `makeFeeds.stationCheck` loader** *(Req 1.7 / Design §7)*
  Add `stationCheck` to the object returned by `makeFeeds` in `src/data.js`.
  - Loads `SOURCES.elevators` and `SOURCES.elevatorEquipments` in parallel.
  - Falls back to `fixtures/station-check.json`.
  - Passes `{ ene, eq }` through the adapt function as-is (raw data; adapters run per-station
    at search time).
  *Test:* `tests/magazine.test.js` — offline `feeds.stationCheck()` resolves without throwing;
  `r.live === false`; `r.data` has `ene` and `eq` arrays.

---

## Session C — Routing, app.js wiring, live region

- [x] **Task C1 — Routing for page 330** *(Req 1.1 / Design §11)*
  In `src/magazine.js`, add a case in `resolvePage`:
  ```js
  if (n === 330) {
    const lastStation = typeof localStorage !== 'undefined'
      ? localStorage.getItem('p100_last_station') || ''
      : '';
    return { pages: [P.stationCheckPage('', '', lastStation)],
             live: true, input: 'station', lastStation };
  }
  ```
  *Test:* `tests/magazine.test.js` —
    - `resolvePage(330, feeds)` offline → `r.input === 'station'`, `r.pages.length === 1`.
    - Buffer is valid 40×25.
    - Add 330 to the existing `'routing resolves every advertised page offline'` test.

- [x] **Task C2 — `app.js` station input mode** *(Req 1.1, 1.2 / Design §8.1–8.3)*
  Add `state.input === 'station'` and `state.input === 'pick'` handling in the keydown handler.
  Add `submitStation()` and `resolveStation()` functions.
  - `submitStation()`: calls `matchStation(query, eq)` → error/pick/resolve branch.
  - `resolveStation(name)`: calls `stationStatus`, builds pages, sets `state.lastStation`,
    writes to `localStorage`, calls `updateTranscript()`.
  - Digit keys 1–8 on the DID YOU MEAN screen pick a candidate.
  - Backspace, Esc, and printable chars handled as in city input mode.
  - `state.input = 'pick'` → digit keys call `resolveStation(state.didYouMean[d-1])`.
  *Test:* `tests/magazine.test.js` — routing test for 330 passes (Task C1); no unit test
  possible for app.js DOM code, so covered by E2E (Task D2).

- [x] **Task C3 — Fastext deep-link subpage** *(Req 1.4 / Design §6, §8.5)*
  Extend `goTo()` in `app.js` to accept an optional `subpageHint` option:
  ```js
  async function goTo(n, { animate = true, subpageHint = null } = {}) {
    ...
    if (subpageHint != null) state.sub = Math.max(0, Math.min(subpageHint, state.pages.length - 1));
    ...
  }
  ```
  Extend the fastext button click handler: when clicking the red fast button on a 330 result
  page and `links[0][2]` is defined, pass it as `subpageHint` to `goTo(320, { subpageHint })`.
  *Test:* E2E (Task D2).

- [x] **Task C4 — `#transcript` element in `index.html`** *(Req 2.1–2.3 / Design §10.1)*
  Add a visually-hidden `role="region"` `aria-live="polite"` div with `id="transcript"` in
  `index.html`. Add the `.sr-only` CSS rule.
  Add `aria-label` to the existing `<canvas id="screen">` element.
  *Test:* `tests/magazine.test.js` does not cover HTML; verified by E2E (Task D3).

- [x] **Task C5 — `updateTranscript()` in `app.js`** *(Req 2.1–2.3 / Design §10.2–10.4)*
  Import `pageTranscript` from `src/transcript.js`.
  Implement `updateTranscript()`: writes `pageTranscript(current(), { reveal: state.reveal })`
  to `document.getElementById('transcript').textContent`.
  Update `canvas.setAttribute('aria-label', ...)` with page number, title, and subpage count.
  Call `updateTranscript()` from:
    - `goTo()` after the page resolves (not during the search animation).
    - Subpage changes via arrow keys.
    - After `state.reveal` toggles.
    - After `resolveStation()` and `submitCity()` resolve.
  Do **not** call it from `frame()`.
  *Test:* E2E assertions in Task D3; unit-tested indirectly via transcript function tests.

---

## Session D — Tests and E2E

- [x] **Task D1 — Full test suite for new units** *(Req 3.1 / Design §14.1–14.3)*
  Ensure all tests from Sessions A and B are in place and passing:
  - `tests/data.test.js`: `normaliseStation`, `matchStation`, `stationStatus`.
  - `tests/pages.test.js`: `stationCheckPage`, `didYouMeanPage`, `stationResultPages`,
    `indexPage` 330 row; all builder outputs valid 40×25.
  - `tests/teletext.test.js` (or new `tests/transcript.test.js`): `pageTranscript` invariants.
  - `tests/property.test.js`: transcript property test.
  - `tests/magazine.test.js`: 330 routing, stationCheck feed loader.
  Run `node --test tests/*.test.js`; all pass.

- [x] **Task D2 — E2E: page 330 search** *(Req 3.3 / Design §14.6)*
  In `tools/e2e.mjs`:
  - Add 330 to the main page-render loop.
  - After navigating to 330, type a station name and press Enter; assert the query appears
    in the prompt row and the page does not crash.
  - Navigate to 330 offline (fixture); type a known fixture station name; press Enter;
    assert a result page appears with `RECORDED FEED`.
  - Assert pressing Esc from the prompt returns to 330 prompt (no crash).
  *Proves:* Req 3.3 — 330 search and pick work live and offline.

- [x] **Task D3 — E2E: transcript region** *(Req 3.3 / Design §14.6)*
  In `tools/e2e.mjs`:
  - After loading page 100, assert `document.getElementById('transcript')` exists and
    `textContent` is non-empty.
  - After navigating to 320, assert transcript is non-empty.
  - Record the transcript on page 100; wait 650 ms (more than one flash tick); re-read it;
    assert it has not changed (flash must not trigger a transcript update).
  - Assert `canvas.getAttribute('aria-label')` contains the page number.
  *Proves:* Req 3.3 — transcript exists, has content, does not flood on flash.

---

## Final validation

- [x] **Task F1 — Full test run** *(all requirements)*
  Run `node --test tests/*.test.js` — all tests pass.
  Run `node tools/e2e.mjs --offline` — all checks pass.
  Verify no temporary files remain in the workspace.

---

## Session R — Review

The a11y-reviewer agent (Task E3) runs after Task F1 completes and reviews the finished phase
against `requirements.md` and `.kiro/steering/accessibility.md`. It appends its findings as new
numbered tasks below. The teletext-editor agent then implements each finding test-first.

- [ ] **Task R0 — Trigger the a11y-reviewer agent** (NOT RUN: the Kiro CLI account hit its monthly usage limit at 5:46 PM ET on Dec 3, during session D; the review below was done by us)
  After Task F1 passes, invoke the `a11y-reviewer` agent defined in
  `.kiro/agents/a11y-reviewer.json`. The agent will:
  1. Read `src/transcript.js`, `src/app.js`, and `index.html`.
  2. Run `node --test tests/*.test.js` and record any failures.
  3. Compare the results against `.kiro/steering/accessibility.md` and
     `.kiro/specs/page100-phase4/requirements.md`.
  4. Append its findings as tasks R1, R2, … under "Session R — Review findings" in this file.
  *Acceptance:* The agent runs without error and either appends at least one finding or
  writes "No findings — all requirements met." Each finding task must include acceptance
  criteria and a test.

### Session R — Review findings (by us, fixed by hand, Dec 3, 2026)

Kiro hit its monthly usage limit in the middle of session D (its last e2e run failed with
`UsageLimitReachedError`), so these findings were fixed by hand rather than sent back to Kiro.
Each fix is its own commit marked "by hand".

- [x] **R1 — Fixture honesty (Req 5.2).** Session A's `fixtures/station-check.json` used real equipment ids
  but paraphrased text (serving, alternativeroute, reasons, dates). Rebuilt verbatim from the live feeds by
  `tools/build-station-fixture.mjs`. All 118 tests still passed on the real data.
- [x] **R2 — Lifts out first (Req 1.3).** Penn Station's first subpage listed three working lifts; the two that
  were out were on later subpages. `stationStatus` now sorts OUT, PLANNED, then in service. Test added.
- [x] **R3 — No mid-word cuts (Req 1.6).** Station name was cut to 14 chars in the masthead ("JACKSON H"),
  headings and serving text were cut mid-word. Full name on row 3, subpage counter in the masthead, serving on
  up to two lines, word-boundary "..." cuts, OUT line keeps the return time. Test added.
- [x] **R4 — Transcript gaps (Req 2.2).** NO MATCH, the DID YOU MEAN list and carousel auto-rotate changed the
  screen without updating `#transcript`. Now they do.
- [x] **R5 — Esc (Req 1.1).** Esc on the 330 prompt reloaded 330, so there was no way out by keyboard (page numbers
  type into the station name). Esc now clears the typed text, and Esc on an empty prompt leaves for 100. E2E added.
- [x] **R6 — Index layout.** Session A fitted the 330 row by packing all ten index rows at stride 1; regrouped
  (live / features / extras) with a NEW P330 line.

---

## Appendix: ENE feed fields relied on

Field names confirmed from live feeds on 2026-12-03.

### `nyct_ene_equipments.json` (equipment directory)

| Field | Used for |
|---|---|
| `station` | Join key to outage records; display on result page |
| `equipmentno` | Join key from outage `equipment` field |
| `equipmenttype` | Classify as `"EL"` or `"ES"` |
| `serving` | Display on result page row 7 |
| `ADA` | Determine verdict and display `ADA/   ` badge |
| `isactive` | Filter to `"Y"` to exclude decommissioned equipment |
| `shortdescription` | Display as equipment heading (fit 24) |
| `alternativeroute` | Show first line on row 22; full text accessible via page 320 |
| `nextadanorth` | Passed through to `nextAdaStation()` for 320 deep-link display |
| `nextadasouth` | Same |

### `nyct_ene.json` (outages — current and future)

| Field | Used for |
|---|---|
| `station` | Station name (matches `equipments.station`) |
| `equipment` | Equipment ID → joins to `equipments.equipmentno` |
| `equipmenttype` | Confirm `"EL"` or `"ES"` |
| `serving` | Secondary serving description (outage record may differ from equip record) |
| `ADA` | Cross-check ADA status |
| `outagedate` | Display as `shortDate(outagedate)` on PLANNED status line |
| `estimatedreturntoservice` | Display as `BACK <shortDate>` on OUT status line |
| `reason` | Display on status line (e.g. `"Maintenance"`, `"Planned Work"`) |
| `isupcomingoutage` | `"N"` → current OUT; `"Y"` → PLANNED |

### Not used by page 330 (present in feeds, not needed here)

`borough`, `ismaintenanceoutage`, `borough`, `nonNYCT`, `redundant`, `busconnections`,
`linesservedbyelevator`, `elevatorsgtfsstopid`, `elevatormrn`, `stationcomplexid`.
