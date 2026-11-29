# Tasks: Page 100 phase 3 — step-free detours

Each task is self-contained and verifiable. Run `node --test tests/*.test.js` after each one.
Requirement numbers refer to `requirements.md`. Design section numbers refer to `design.md`.

---

- [x] **Task 1 — Add URL constants** *(Req 4.1 / Design §3)*
  Add `elevatorEquipments` and `elevatorUpcoming` to `SOURCES` in `src/data.js`.
  No new behaviour; existing tests must still pass.
  *Proves:* `SOURCES.elevatorEquipments` and `SOURCES.elevatorUpcoming` are defined strings.

- [x] **Task 2 — `elevatorDetours` adapter** *(Req 1.1, 1.3, 4.1 / Design §2.1)*
  Write and export `elevatorDetours(eneRaw, equipmentsRaw)` in `src/data.js`.
  - Filters `eneRaw` to `isupcomingoutage === "N"`, `ADA === "Y"`, `equipmenttype === "EL"`.
  - Joins each outage to its equipment record via `equipment` → `equipmentno`.
  - Returns array of detour objects with fields: `station`, `lines`, `equipment`, `serving`,
    `back`, `reason`, `altRoute`, `nextNorth`, `nextSouth`, `shortDesc`, `hasEquipRecord`.
  - Sorts by `station` alphabetically.
  - Returns empty array when input is empty or nil.
  *Test:* `tests/pages.test.js` — `elevatorDetours` adapter unit tests (filter, join, sort, empty).

- [x] **Task 3 — `upcomingOutages` adapter** *(Req 2.1, 4.1 / Design §2.2)*
  Write and export `upcomingOutages(upcomingRaw)` in `src/data.js`.
  - Filters to `ADA === "Y"`, `equipmenttype === "EL"` (defensive; upcoming feed may include non-ADA).
  - Sorts by `outagedate` ascending (soonest first).
  - Returns array of objects with: `station`, `lines`, `equipment`, `serving`, `start`, `back`, `reason`.
  - Returns empty array when input is empty or nil.
  *Test:* `tests/pages.test.js` — `upcomingOutages` adapter unit tests (filter, sort, empty).

- [x] **Task 4 — `detours.json` fixture** *(Req 4.2 / Design §4)*
  Create `fixtures/detours.json` as `{ "ene": [...], "eq": [...] }`.
  - `ene`: 2–3 real outage records from the live ENE feed, all with `isupcomingoutage: "N"`,
    `ADA: "Y"`, `equipmenttype: "EL"`. Include at least one with a matching `eq` entry that
    has a non-empty `alternativeroute`, and at least one that either has no matching `eq` entry
    or whose `eq` entry has `alternativeroute: ""`.
  - `eq`: only the equipment records whose `equipmentno` matches one of the `ene.equipment` values,
    plus optionally one record with `alternativeroute: ""` for the fallback branch.
  - All text values taken verbatim from the live feed; no invented content.
  *Test:* Task 2's adapter test loads this fixture without throwing.

- [x] **Task 5 — `upcoming.json` fixture** *(Req 4.2 / Design §4)*
  Create `fixtures/upcoming.json` as a plain JSON array.
  - 3–5 entries from the live `nyct_ene_upcoming.json` feed, all with `isupcomingoutage: "Y"`,
    `ADA: "Y"`, `equipmenttype: "EL"`.
  - Sorted by `outagedate` ascending.
  - All text values taken verbatim from the live feed.
  *Test:* Task 3's adapter test loads this fixture without throwing.

- [x] **Task 6 — `detourPages` builder** *(Req 1.1–1.6 / Design §5.1, §6)*
  Write and export `detourPages(detours, live)` in `src/pages.js`.
  - Empty `detours` array → one "every lift is running" page (Design §5.1c).
  - Each non-empty entry produces one or more physical subpages (Design §5.1a, §5.1b):
    - Rows 1–2: masthead `STEP-FREE DETOURS` (cyan/blue), subpage counter `<n>/<total>`.
    - Row 4: station (yellow, fit 24) + lines (cyan, right-aligned, fit 12).
    - Row 5–6: `serving` text wrapped to 38 columns (white).
    - Row 7: `BACK: <shortDate(back)>  REASON: <reason>` (cyan).
    - Row 9: `DETOUR:` header (green); or `NO DETOUR INFO - SEE P.310` (yellow) if no record.
    - Rows 10–20: wrapped `altRoute` lines (white), 11 lines maximum on first physical subpage.
    - Row 22–23: `NEXT ADA NORTH:` / `NEXT ADA SOUTH:` (cyan) when non-empty.
    - Continuation subpage starts with same header rows 4–7, row 8 `...CONTINUED` (magenta),
      then remaining alt-route lines from row 9.
  - Row 23: footer (live/recorded).
  - Row 24: Fastext `[ELEVATORS 310, PLANNED 321, SUBWAY 300, INDEX 100]`.
  *Test:* `tests/pages.test.js` — detourPages all subpages valid 40×25; empty state; long altRoute
  produces ≥2 subpages; continuation reconstructs full text; missing equip record shows fallback.

- [x] **Task 7 — `upcomingPages` builder** *(Req 2.1 / Design §5.2)*
  Write and export `upcomingPages(upcomingOutages, live)` in `src/pages.js`.
  - Empty array → single page with "no planned outages" message.
  - 5 entries per subpage (3 rows each):
    - Row 1–2: masthead `PLANNED OUTAGES` (yellow/blue), counter.
    - Row 4: column headers (white).
    - For each entry at rows 5, 9, 13, 17, 21: station+lines then serving then back/reason.
  - Row 22: total count line (cyan).
  - Row 23: footer.
  - Row 24: Fastext `[ELEVATORS 310, DETOURS 320, SUBWAY 300, INDEX 100]`.
  *Test:* `tests/pages.test.js` — upcomingPages all subpages valid 40×25; empty state; Fastext links.

- [x] **Task 8 — `makeFeeds` additions** *(Req 3.2 / Design §3)*
  Add `detours` and `upcoming` loaders to the object returned by `makeFeeds` in `src/data.js`.
  - `detours()` loads `SOURCES.elevators` + `SOURCES.elevatorEquipments` in parallel, falls back to
    `fixtures/detours.json`, passes `{ ene, eq }` to `elevatorDetours`.
  - `upcoming()` loads `SOURCES.elevatorUpcoming`, falls back to `fixtures/upcoming.json`, passes
    array to `upcomingOutages`.
  *Test:* `tests/magazine.test.js` offline routing test covers pages 320 and 321 (Task 10).

- [x] **Task 9 — Routing in `magazine.js`** *(Req 3.1, 3.2 / Design §7)*
  Add cases to `resolvePage` in `src/magazine.js`:
  - `n === 320` → `feeds.detours()` → `P.detourPages(r.data, r.live)`.
  - `n === 321` → `feeds.upcoming()` → `P.upcomingPages(r.data, r.live)`.
  *Test:* `tests/magazine.test.js` — 320 and 321 resolve offline without `missing: true`.

- [x] **Task 10 — Update `'routing resolves every advertised page offline'` test** *(Req 5.1)*
  In `tests/magazine.test.js`, add `320` and `321` to the page list in that test.
  Assert `r.live === false` for both in offline mode.
  *Proves:* Req 3.2 — both pages fall back to recorded fixtures.

- [x] **Task 11 — Update `'every page in the magazine is a valid 40x25 buffer'` test** *(Req 5.1)*
  In `tests/pages.test.js`, import `elevatorDetours` and `upcomingOutages` from `src/data.js`.
  Add to the `all` array:
  ```js
  ...P.detourPages(elevatorDetours(fx('detours.json').ene, fx('detours.json').eq), false),
  ...P.detourPages([], true),
  ...P.upcomingPages(upcomingOutages(fx('upcoming.json')), false),
  ...P.upcomingPages([], true),
  ```
  *Proves:* Req 5.1 — 40×25 clipping and validity for both builders.

- [x] **Task 12 — Page 310 Fastext update** *(Req 3.1)*
  In `src/pages.js`, in `elevatorPages`, change the `fastext` call from
  `[['SUBWAY', 300], ['HISTORY', 500], ['WEATHER', 400], ['INDEX', 100]]`
  to `[['DETOURS', 320], ['PLANNED', 321], ['SUBWAY', 300], ['INDEX', 100]]`.
  *Test:* `tests/pages.test.js` — existing or new assertion that page 310's Fastext links[0][1] === 320
  and links[1][1] === 321. Update any existing test that checks the old 310 Fastext links.

- [x] **Task 13 — Property test: word wrap** *(Req 5.2)*
  In `tests/property.test.js`, add:
  ```
  FOR ANY string text (up to 500 chars):
    lines = wrap(text.trim().replace(/\s+/g, ' '), 38)
    ASSERT every line.length <= 38
    ASSERT lines.join(' ').trim() === text.trim().replace(/\s+/g, ' ')
  ```
  Use `fc.string` filtered to printable ASCII only (codes 0x20–0x7e), or use
  `fc.array(fc.string({ unit: 'ascii' }))` mapped to words joined by spaces.
  *Proves:* Req 5.2 — wrap never exceeds column budget and never loses a word.

- [x] **Task 14 — E2E additions** *(Req 5.3)*
  In `tools/e2e.mjs`:
  - Add `320` and `321` to the main page loop.
  - After navigating to 310, click the red Fastext button and assert the page changes to 320.
  *Proves:* Req 5.3 — 320 and 321 render live and offline; 310 Fastext reaches 320.

- [x] **Task 15 — Final validation**
  Run `node --test tests/*.test.js` (all pass) then `node tools/e2e.mjs --offline` (all pass).
  Remove any temporary files created during development.

- [x] **Task 16 — Page 310 return time never cut off** *(Req 1.2, found in review)*
  On page 310 the second line of an outage (`<reason>. Back <date>`) is fitted to 37 columns, so long
  reasons such as "Under Investigation" cut the return time ("Back 29 NOV 06:0"). Shorten known long
  reasons (e.g. "Under Investigation" -> "Investigating", "Planned Work" stays) and, if it still does not
  fit, drop the reason before the time: the return time must always be complete.
  *Test:* `tests/pages.test.js` — with the real "Under Investigation" fixture record, the 310 row contains the full `Back <d> <MON> <hh:mm><am|pm>`.

- [x] **Task 17 — Page 321 rows collide with the footer** *(Req 2, found in review of docs/screenshots/321.png)*
  Five 4-row entries starting at row 5 run into row 22, so the fifth entry overprints the
  "N PLANNED ADA ELEVATOR OUTAGES" line ("...OUTAGES ntenance"). The LINES column (8 wide) also cuts
  "L/N/Q/R/W" to "L/N/Q/R/", and the serving text is cut after one line ("Mezzanine to platform for Far").
  Use 4 entries per subpage, each exactly 4 rows: station + lines + start; serving wrapped to 2 lines
  (ellipsis "…" only if a third line would be needed); BACK + reason. Columns: station 20, lines 10, start 8.
  No entry may write on row 21 or below; the count line stays on row 22.
  *Test:* `tests/pages.test.js` — with the 64-record live-sized input every 321 subpage has nothing from an
  entry on rows 21+, and "L/N/Q/R/W" appears in full.

- [x] **Task 18 — Page 320 masthead counter matches the subpage counter** *(Req 1.6, found in review of docs/screenshots/320.png)*
  The masthead says "1/15" (detour index) while the status bar says "1/24" (physical subpage), and a
  continuation shows "1+/15". Teletext readers expect one counter: use the physical subpage number over
  the total number of subpages (e.g. "1/24", "2/24") in the masthead too. Keep "...CONTINUED" on
  continuation subpages.
  *Test:* every 320 subpage's masthead counter equals `${i+1}/${pages.length}`.

- [x] **Task 19 — Page 320 "serving" text cut mid-sentence** *(Req 1.3)*
  Serving is wrapped to 38 and only 2 lines are shown, so "B/D mezzanine to Woodlawn-bound 4 platform and
  mezzanine for" loses its end. Show up to 3 serving lines (rows 5-7) and move BACK/REASON to row 8; the
  detour body starts one row lower (shrink BODY_FIRST/BODY_CONT by one so nothing reaches row 21). If the
  serving text needs more than 3 lines, end the third line with "…".
  *Test:* with the real 161 St-Yankee Stadium fixture record, the full serving text (or a "…" ending) is on the page and no body row is beyond row 20.
