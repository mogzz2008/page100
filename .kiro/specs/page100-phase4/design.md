# Design: Page 100 phase 4 — station check (page 330) and screen-reader transcripts

## 1. Live feed field inventory

Field names taken from the live feeds on 2026-12-03. Feeds confirmed: all three ENE endpoints
return the same schema as documented in phase 3 design. No new fields; details below are the
subset relevant to phase 4.

### `nyct_ene_equipments.json` — fields used by page 330

| Field | Type | Notes |
|---|---|---|
| `station` | string | Human name, e.g. `"125 St"`. **Join key to outage feeds by station name.** |
| `equipmentno` | string | Equipment ID, e.g. `"EL142"`. Join key to outage feeds. |
| `equipmenttype` | string | `"EL"` or `"ES"` |
| `serving` | string | Detailed description of what the lift serves |
| `ADA` | string | `"Y"` or `"N"` |
| `isactive` | string | `"Y"` or `"N"` — filter to `"Y"` to exclude decommissioned equipment |
| `shortdescription` | string | Brief label, e.g. `"Street to Brooklyn-bound platform"` |
| `alternativeroute` | string | Full prose detour advice. May be empty. |
| `nextadanorth` | string | e.g. `"117, L"` or `"148, A, C / 389, B, D"`. Empty string when none known. |
| `nextadasouth` | string | Same format. Empty string when none known. |

Equipment records with `isactive: "N"` are excluded from the 330 display. The equipments feed
is the only source of which lifts exist at each station; outage feeds reference equipment by
`equipmentno`, which joins to `equipmentno` in the equipments feed.

### `nyct_ene.json` — fields used by page 330 station check

| Field | Type | Notes |
|---|---|---|
| `station` | string | Human name — may differ slightly from equipments feed name |
| `equipment` | string | Equipment ID. Join key to `equipmentno` in equipments feed. |
| `equipmenttype` | string | `"EL"` or `"ES"` |
| `serving` | string | Free text |
| `ADA` | string | `"Y"` or `"N"` |
| `outagedate` | string | `"MM/DD/YYYY HH:MM:SS AM/PM"` |
| `estimatedreturntoservice` | string | Same format |
| `reason` | string | `"Maintenance"`, `"Planned Work"`, `"Inspection"`, etc. |
| `isupcomingoutage` | string | `"Y"` = future; `"N"` = current outage |

The ENE feed contains **all** entries: both current (`isupcomingoutage: "N"`) and upcoming
(`isupcomingoutage: "Y"`). Page 330 uses both: current outages set the status to LIFT OUT,
upcoming entries with `isupcomingoutage: "Y"` set the status to PLANNED CLOSURE.

### `nyct_ene_upcoming.json` — same schema as `nyct_ene.json`

Only contains upcoming outages (`isupcomingoutage: "Y"`). Page 330 reads from the ENE feed
directly, so the upcoming feed is not fetched separately for page 330; it is already used by
page 321.

**Live observation (2026-12-03):** The feed contained 230 records. 34 had `isupcomingoutage: "N"`
(current outages) and 196 had `isupcomingoutage: "Y"` (upcoming). Of the 34 current outages,
12 were ADA elevators (`ADA: "Y"`, `equipmenttype: "EL"`), spread across stations including
34 St-Penn Station (EL226, EL228), Simpson St, Fulton St, Utica Av, Rockaway Blvd, 61 St-Woodside,
49 St, 161 St-Yankee Stadium, Flushing-Main St, and 42 St-Port Authority Bus Terminal. The
adapter must handle both states: feeds where every record is `"Y"` (all clear) and feeds where
`"N"` records are present (lifts currently out).


## 2. Data flow for page 330

```
nyct_ene_equipments.json ──────────────────────────────────────────────────────► stationEquipment()
  (all equipment at a station, indexed by station name key)                            │
                                                                                       │
nyct_ene.json ──filter by equipmentno set for the station──────────────────────► outagesByEquipment()
  (current: isupcomingoutage=N; planned: isupcomingoutage=Y)                           │
                                                                                       │
stationEquipment + outages ──────────────────────────────────────────────────► stationStatus()
                                                                                       │
                                                                           { equipments[], verdict }
                                                                                       │
                                                                              stationCheckPage()
                                                                                       │
                                                                           pages 330+subpages
```

The equipments and ENE feeds are the **same two feeds already loaded** for pages 310/320/321.
Page 330 reuses the existing `detours()` feed loader (which loads both `nyct_ene.json` and
`nyct_ene_equipments.json` together). No new network requests.


## 3. Station name normaliser and matcher

### 3.1 Normalisation

```js
export function normaliseStation(s) {
  return String(s)
    .toLowerCase()
    // expand common abbreviations before stripping punctuation
    .replace(/\bst\.?\b/g, 'street')
    .replace(/\bav\.?\b/g, 'avenue')
    .replace(/\bblvd\.?\b/g, 'boulevard')
    .replace(/\bpkwy\.?\b/g, 'parkway')
    .replace(/\bsq\.?\b/g, 'square')
    .replace(/\brd\.?\b/g, 'road')
    .replace(/\bpl\.?\b/g, 'place')
    // strip punctuation and extra whitespace
    .replace(/[-\/\\.,'()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
```

Applied to both the query and every candidate station name before comparison.

### 3.2 Two-stage matching

**Stage 1 — exact token subset.** The normalised query tokens must all appear in the
normalised candidate. "74 street broadway" matches "74 St-Broadway" because both normalise
to tokens {74, street, broadway}. "herald sq" matches "34 St-Herald Sq" because {herald,
square} ⊆ {34, street, herald, square}.

**Stage 2 — prefix / substring fallback.** If stage 1 returns no candidates, try: does the
normalised candidate *contain* the normalised query as a substring? "jackson hts" is 3/4 of
a way to "jackson hts-roosevelt avenue", so substring wins. This handles truncated names.

**Tie-breaking.** When multiple candidates match, prefer the one with the fewest extra tokens
(closest match). "14 St" matches several entries with "14" in their name; prefer the one
whose normalised name is shortest minus the query tokens.

### 3.3 `matchStation(query, equipmentsRaw)` → array of matched station names

```
input:  raw user query string, full equipments array
output: array of unique station names, sorted by closeness
```

1. Build the unique set of active station names from `equipmentsRaw` where `isactive === "Y"`.
2. Normalise the query.
3. If query is empty, return `[]`.
4. Run stage 1; if results, return them sorted by closeness.
5. Run stage 2 on the full set; return results sorted by closeness.
6. Return `[]` if no match.

The function is pure (no fetch, no side effects) and exported from `src/stations.js` alongside
the existing `STATION_NAMES` map.


## 4. `stationStatus(stationName, eneRaw, equipmentsRaw)` adapter

Exported from `src/data.js`. Pure function.

```
input:  exact station name string (from matchStation output),
        raw ENE array, raw equipments array
output: { equipments[], verdict, outStation }
```

**Step 1.** Collect all equipment records for the station:
```js
const eq = equipmentsRaw.filter(r => r.station === stationName && r.isactive === 'Y');
```

**Step 2.** Build an outage index from the ENE feed, keyed by `equipment`:
```js
const outageMap = new Map();
for (const o of eneRaw) {
  if (!outageMap.has(o.equipment)) outageMap.set(o.equipment, []);
  outageMap.get(o.equipment).push(o);
}
```

**Step 3.** For each equipment record, determine its status:
- If any outage with `isupcomingoutage === "N"` → `{ status: 'OUT', outage: <current record> }`
- Else if any outage with `isupcomingoutage === "Y"` → `{ status: 'PLANNED', outage: <soonest> }`
- Else → `{ status: 'OK' }`

**Step 4.** Compute the verdict:
- If `eq` is empty → `'NO LIFTS LISTED'`
- Else if any ADA elevator (`ADA === "Y"`, `equipmenttype === "EL"`) has `status === 'OUT'` → `'LIFT OUT'`
- Else → `'STEP-FREE NOW'`

**Step 5.** `outStation` = the first detour object from the existing `elevatorDetours()` result
for this station, used to find the matching 320 subpage index for the red Fastext key deep-link.

Return:
```js
{
  stationName,            // string — exact name as it appears in the feed
  equipments: [           // array, ADA elevators first, then escalators, then non-ADA
    {
      equipmentno,        // string, e.g. "EL142"
      equipmenttype,      // "EL" or "ES"
      ada,                // boolean (ADA === "Y")
      serving,            // string from equipments feed
      shortdescription,   // string
      status,             // "OK" | "OUT" | "PLANNED"
      outage,             // outage record or null
      alternativeroute,   // string (may be empty)
      nextadanorth,       // string (may be empty)
      nextadasouth,       // string (may be empty)
    },
    ...
  ],
  verdict,                // "STEP-FREE NOW" | "LIFT OUT" | "NO LIFTS LISTED"
  detourSubpageIndex,     // 0-based index into detourPages() array for this station, or -1
}
```

Sort order: ADA elevators (`ADA=Y`, `equipmenttype=EL`) first, then non-ADA elevators, then
escalators. Within each group, sort by `equipmentno`.


## 5. Page 330 — layout

Row 0 is the header. Row 24 is Fastext. The builder may use rows 1–23.

### 5.1 Prompt page (no station selected or search box open)

```
Row  1–2  masthead STATION CHECK (cyan/blue, double-height)
Row  4    TYPE YOUR STATION + ENTER (white)
Row  5    e.g. "Jackson Hts", "Herald Sq", "W 4 St" (cyan, examples)
Row  7    [prompt box] > <query>■  (yellow/blue band, 36 cols)
Row  9    [error line, red — shown only when no match]
Row 11    LAST CHECKED: <name> (green — shown only when a station is remembered)
Row 24    Fastext [ELEVATORS 310, DETOURS 320, SUBWAY 300, INDEX 100]
```

This page is returned from `stationCheckPage()` with `state.input === 'station'`.
It exactly mirrors `cityPromptPage()` in `src/pages.js`: a pure function that takes
`(query, error, lastStation)` and returns a 25×40 buffer.

### 5.2 "Did you mean" list page (multiple matches)

When `matchStation()` returns 2–8 candidates:
```
Row  1–2  masthead STATION CHECK (cyan/blue)
Row  4    DID YOU MEAN: (yellow)
Row  5    1. <station name 1> (white)
Row  6    2. <station name 2> (white)
     ...  up to 8 candidates on rows 5-12
Row 14    PRESS 1-8 TO SELECT (cyan)
Row 24    Fastext [ELEVATORS 310, DETOURS 320, SUBWAY 300, INDEX 100]
```

Returned as a page buffer; digit key handling in `app.js` captures 1–8 to pick a station.

### 5.3 Main result page (station found)

One or more physical subpages for one station; always a single-station view.

```
Row  1–2  masthead STATION CHECK (cyan/blue, right: <name 14 chars max>)
Row  3    blank
Row  4    [verdict band]: green for STEP-FREE NOW, red for LIFT OUT, cyan for NO LIFTS LISTED
           STEP-FREE NOW / LIFT OUT / NO LIFTS LISTED  (full-width band)
Row  5    blank
Row  6    [equipment 1 heading]
           LIFT (or ESC) <shortdescription, fit 24> <ADA/   , 4> (yellow if OUT, green if OK)
Row  7    serving description, wrap 38 (white)
Row  8    [status line]:
           IN SERVICE  or
           OUT: <reason>.  BACK <shortDate(back)>  (red)  or
           PLANNED <shortDate(start)> (magenta)
Row  9    blank (or next equipment if space allows)
Row 10–... repeat rows 6-9 for each lift/escalator, up to row 20
Row 21    blank
Row 22    <altRoute first line from first OUT elevator, or empty> (cyan)
Row 23    footer LIVE FEED / RECORDED FEED
Row 24    Fastext [see §5.4]
```

**Equipment slot budget:** Rows 6-20 = 15 rows. Each equipment takes 3 rows (heading, serving,
status) + 1 blank = 4 rows, so 3 items fit on one physical subpage (12 rows = rows 6-17) with
rows 18-20 spare for a 4th short entry. If the station has 4 or more lifts, fill up to row 20
then continue on the next subpage with the same masthead and verdict. The continuation subpage
uses a `...CONTINUED` marker on row 5 and starts equipment entries at row 6.

**Long `alternativeroute`:** Only the first OUT elevator's detour advice is shown on row 22
(one line, cyan). The full advice is accessible from page 320 via the red Fastext key.

### 5.4 Fastext on the result page

When any ADA elevator at the station is OUT and a matching 320 detour subpage exists:
```
Fastext: [DETOUR 320, PLANNED 321, ELEVATORS 310, INDEX 100]
```
where the red key opens page 320. The detour subpage deep-link is encoded in the page number:
page 320 is loaded and the app's subpage counter is advanced to `detourSubpageIndex` (see §6).

When the station is step-free (no current outages):
```
Fastext: [ELEVATORS 310, PLANNED 321, SUBWAY 300, INDEX 100]
```

### 5.5 Empty state and no-match state

No-match: handled by keeping the prompt open with an error on row 9 (§5.1).
No lifts listed: verdict band on row 4, row 6 says `NO ELEVATOR DATA FOR THIS STATION.` (white).

### 5.6 Offline

When the feed falls back to the fixture, row 23 reads `RECORDED FEED` in yellow (standard
`footer()` function). The fixture must include at least one OUT station and one STEP-FREE station.


## 6. Red key deep-link to page 320

Requirement 1.4: when a lift is out, the red Fastext key opens the matching 320 detour subpage.

**How it works:** `stationCheckPage()` stores `detourSubpageIndex` in the page buffer's
`links` array just as `fastext()` does, but as an extended link: instead of `[label, pageNumber]`
the red entry is `[label, pageNumber, subpageHint]`. The `subpageHint` is the 0-based index into
the array returned by `detourPages()` for this station.

In `app.js`, `goTo(320)` already navigates to 320 and sets `state.sub = 0`. Add a check: if
the link that triggered navigation carries a `subpageHint`, set `state.sub = subpageHint` after
the page resolves. The page already carousels; forcing the initial subpage just skips the wait.

The `detourSubpageIndex` is computed by calling `elevatorDetours()` on the loaded feed and
finding the first detour whose `station === stationName`. Because 320 paginates one-detour-
per-subpage (or more for continuation), the index is the cumulative count of physical subpages
before this station's first detour.

If no matching detour is found (station is step-free or no equip record), `detourSubpageIndex`
is `-1` and the red key falls back to `[ELEVATORS, 310]`.


## 7. `makeFeeds` addition in `src/data.js`

Add a new loader:
```js
stationCheck: () => load('stationCheck',
  async () => {
    const [ene, eq] = await Promise.all([
      getJSON(SOURCES.elevators, fetchImpl, timeoutMs),
      getJSON(SOURCES.elevatorEquipments, fetchImpl, timeoutMs),
    ]);
    return { ene, eq };
  },
  'station-check.json',
  ({ ene, eq }) => ({ ene, eq })   // return raw; adapter runs per-station at search time
),
```

The fixture `station-check.json` is `{ "ene": [...], "eq": [...] }` using the same trimmed
format as `detours.json` but covering 3 stations: one with a current ADA elevator out, one
with only planned outages, and one that is fully step-free (all elevators in service). The
equipments records for each station are trimmed to the fields the adapter uses.


## 8. App.js changes

### 8.1 Input mode `'station'`

Add a new `state.input === 'station'` branch to the keydown handler, mirroring the
`'city'` branch:
```js
if (state.input === 'station') {
  if (k === 'Enter')     { await submitStation(); return; }
  if (k === 'Escape')    { await goTo(330); return; }
  if (k === 'Backspace') { state.query = state.query.slice(0, -1); }
  else if (/^[A-Za-z0-9 \-\/.]$/.test(k) && state.query.length < 30) state.query += k;
  else return;
  ev.preventDefault();
  state.pages = [stationCheckPage(state.query, state.error, state.lastStation)]; frame();
  return;
}
```

When `state.input === 'pick'` (the DID YOU MEAN screen), digit keys 1–8 pick a candidate
directly. Any other key is ignored.

### 8.2 `submitStation()`

```js
async function submitStation() {
  const q = state.query.trim();
  if (!q) return;
  const { ene, eq } = (await feeds.stationCheck()).data;
  const matches = matchStation(q, eq);
  if (!matches.length) {
    state.error = `NO MATCH FOR "${q.toUpperCase()}"`;
    state.pages = [stationCheckPage(state.query, state.error, state.lastStation)]; frame();
    return;
  }
  if (matches.length > 1) {
    state.didYouMean = matches;
    state.pages = [didYouMeanPage(matches)]; state.input = 'pick'; frame();
    return;
  }
  await resolveStation(matches[0]);
}

async function resolveStation(stationName) {
  const { ene, eq } = (await feeds.stationCheck()).data;
  const result = stationStatus(stationName, ene, eq);
  state.lastStation = stationName;
  localStorage.setItem('p100_last_station', stationName);
  state.query = ''; state.error = '';
  state.pages = stationResultPages(result, (await feeds.stationCheck()).live);
  state.input = null; state.sub = 0;
  updateTranscript();
  frame();
}
```

### 8.3 Last-station persistence

On load, `app.js` reads `localStorage.getItem('p100_last_station')`. When the user navigates
to 330, if `lastStation` is set, `resolvePage(330)` returns `{ input: 'station', lastStation }`.
The magazine resolves 330 to the prompt page with the last station shown; app.js offers it on
the prompt. If the user presses Enter with an empty query and `lastStation` is set, resolve
the last station immediately.

```js
if (n === 330) {
  const lastStation = typeof localStorage !== 'undefined'
    ? localStorage.getItem('p100_last_station') || ''
    : '';
  return {
    pages: [P.stationCheckPage('', '', lastStation)],
    live: true,
    input: 'station',
    lastStation,
  };
}
```

### 8.4 Index page addition

Add a row to `indexPage()` in `src/pages.js`:
```
[330, 'STATION CHECK', 'Is my stop step-free?', C.ALPHA_CYAN],
```

Place it after the `[310, 'ELEVATORS', ...]` row.

### 8.5 Fastext deep-link subpage

In `goTo()`, after `state.pages = res.pages`, add:
```js
if (res.subpageHint != null) state.sub = Math.max(0,
  Math.min(res.subpageHint, res.pages.length - 1));
```

`resolvePage` passes `subpageHint` when the red key on 330 triggers navigation to 320:
```js
const link = current().links?.[0];
if (link?.[1] === 320 && link?.[2] != null) {
  return goTo(320, { subpageHint: link[2] });
}
```
(The existing `fastLink(0)` only returns the page number; we extend it to return the full
link tuple when navigating by fastext.)


## 9. Transcript function (`src/transcript.js`)

A new pure module. No DOM imports. Exported to `app.js` for the live-region update.

### 9.1 `pageTranscript(page, { reveal = false } = {})` → string

```
input:  25×40 page buffer (the raw codes array, as built by PageBuilder)
output: plain-text string, rows 1–23 in reading order
```

**Algorithm:**

1. Call `decodePage(page)` from `teletext.js` to get the decoded cell array (25 rows of 40
   decoded cells), which already applies double-height suppression and control logic.

2. For rows 1–23 (skip row 0 = header, row 24 = Fastext):
   a. Skip the row entirely if `row[0].hidden === true` (double-height continuation).
   b. For each cell in the row, build a character string:
      - If `cell.conceal && !reveal`: skip the cell (output nothing — hidden text omitted).
      - If `cell.mosaic || cell.heldGlyph`: skip the cell (mosaics omitted per Req 2.1).
      - If `cell.ch === 0x20` or `cell.ch < 0x20`: output a space.
      - Otherwise: output `codeToChar(cell.ch)`.
   c. Trim trailing spaces from the resulting row string.
   d. If the trimmed row string is empty, skip it.

3. Join non-empty rows with `\n`.

4. The result must contain no character with codepoint 0x00–0x1F (control codes). Assert in
   tests: `for (const ch of result) ch.codePointAt(0) >= 0x20`.

5. The result must have at most 23 non-empty lines (rows 1–23 minus suppressed DH rows and
   blank rows). Assert: `result.split('\n').length <= 23`.

### 9.2 Control codes never reach the transcript

`decodePage()` already replaces control cells with `cell.ch = 0x20` (space) and sets
`cell.control` to the original code. The transcript skips `cell.ch < 0x20` explicitly as a
belt-and-suspenders guard.

### 9.3 Double height

Row n is double-height when `row[n].some(c => c.dbl && c.control === undefined)`. Row n+1 is
suppressed by `decodePage()` and has `hidden: true`. The transcript skips row n+1 completely,
so double-height rows are read once (Req 2.1).

### 9.4 Flash

Flash cells are always included in the transcript — the `cell.flash` flag only affects
visual rendering, not the text reading. This avoids screen readers announcing text arrival
and departure every 500 ms.

### 9.5 Concealed text

The `reveal` option mirrors the `state.reveal` flag in `app.js`. When `reveal === false`
(default), concealed cells produce no text. When `reveal === true`, they produce their
character. The transcript is regenerated whenever `reveal` changes.


## 10. `app.js` live-region integration

### 10.1 HTML element

In `index.html`, add one element inside `<body>` (outside the canvas container):
```html
<div id="transcript"
     role="region"
     aria-live="polite"
     aria-label="Page transcript"
     class="sr-only"></div>
```

The CSS class `sr-only` applies:
```css
.sr-only {
  position: absolute; width: 1px; height: 1px;
  padding: 0; overflow: hidden; clip: rect(0,0,0,0);
  white-space: nowrap; border: 0;
}
```

### 10.2 `updateTranscript()`

A function in `app.js`, called after every navigation that changes the visible page content.
It must **not** be called by `frame()`, since `frame()` runs every 500 ms (flash) and would
flood the screen reader.

```js
function updateTranscript() {
  const page = state.editor ? state.edit.page : current();
  const text = pageTranscript(page, { reveal: state.reveal });
  document.getElementById('transcript').textContent = text;
}
```

### 10.3 When to call `updateTranscript()`

Call it:
- After `goTo()` resolves (a new page arrived).
- After subpage changes (arrow keys, carousel tick) — but not for the carousel tick triggered by
  the 9-second timer if it is only cycling an existing set.
- After the reveal state changes (`?` key / btn-reveal click).
- After station or city search resolves (the prompt page changes content).

Do **not** call it:
- Inside `frame()` (called every 500 ms for flash).
- On clock ticks (header row 0 is excluded from the transcript anyway).
- On search animation (page is not yet resolved).

### 10.4 Canvas `aria-label`

In `app.js`, update the canvas element's `aria-label` after each `goTo()`:
```js
const sub = state.pages.length > 1 ? `, ${state.sub + 1} of ${state.pages.length}` : '';
canvas.setAttribute('aria-label', `Page ${state.showing}${sub}`);
```

Add a human-readable page title lookup for common pages:
```js
const PAGE_TITLES = {
  100: 'index', 101: 'headlines', 300: 'subway status', 310: 'elevator outages',
  320: 'step-free detours', 321: 'planned outages', 330: 'station check',
  400: 'weather', 500: 'on this day', 600: 'gallery', 700: 'editor', 888: 'about',
};
const title = PAGE_TITLES[state.showing] || '';
canvas.setAttribute('aria-label',
  `Page ${state.showing}${title ? ', ' + title : ''}${sub}`);
```


## 11. Routing in `src/magazine.js`

Add one case to `resolvePage`:
```js
if (n === 330) {
  const lastStation = typeof localStorage !== 'undefined'
    ? localStorage.getItem('p100_last_station') || ''
    : '';
  return {
    pages: [P.stationCheckPage('', '', lastStation)],
    live: true,
    input: 'station',
    lastStation,
  };
}
```

`magazine.js` must remain DOM-free. It cannot call `localStorage` directly in a Node.js
test environment. The `localStorage` lookup is guarded by `typeof localStorage !== 'undefined'`,
so tests run cleanly.

The actual station result pages are built in `app.js` by `resolveStation()`, not inside
`resolvePage`. This keeps `resolvePage` as a pure resolver and the interactive search state
in `app.js` where it belongs.


## 12. `src/stations.js` additions

Add and export:
- `normaliseStation(s)` (§3.1)
- `matchStation(query, equipmentsRaw)` (§3.3)

The existing `STATION_NAMES` map stays; it is used by `nextAdaStation()` in `data.js`.


## 13. Kiro tooling

### 13.1 `.kiro/steering/accessibility.md`

A new always-included steering document. Contents:
- The `<canvas>` MUST carry an `aria-label` naming the page on air.
- The app MUST keep a `role="region"` `aria-live="polite"` text region updated on navigation.
- The transcript MUST exclude mosaics, concealed text (unless revealed), and row 0 and row 24.
- Double-height rows MUST be read once; the hidden continuation row MUST be skipped.
- The transcript MUST NOT update on flash or clock ticks.
- The transcript MUST come from a pure function in `src/transcript.js`, unit-tested.
- Page 700 (editor) is out of scope for live announcements.
- Every new interactive prompt page (like 330, 401) MUST include a plain-text description of
  the input it expects, visible on the page so a screen reader reads it.

### 13.2 Hook: transcript and station tests on save

New file `.kiro/hooks/a11y-on-save.json`:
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

This runs the pure-function tests (transcript, station matcher, property tests) on every save
of the four files most likely to break them, without running the full suite.

### 13.3 Agent: `a11y-reviewer`

New file `.kiro/agents/a11y-reviewer.json`:
```json
{
  "name": "a11y-reviewer",
  "description": "Reviews a finished phase against the accessibility spec and writes new tasks",
  "prompt": "You are a read-only accessibility auditor for Page 100. ...",
  "tools": ["read", "shell", "write"],
  "resources": [
    "file://.kiro/steering/accessibility.md",
    "file://.kiro/specs/page100-phase4/requirements.md"
  ]
}
```

The prompt instructs the agent to: (1) read `src/transcript.js`, `src/app.js`, and
`index.html`; (2) run `node --test tests/*.test.js`; (3) compare the result against
`requirements.md` and `accessibility.md`; and (4) append numbered tasks to `tasks.md`
under a new section `## Session R — Review findings`.

The agent has `read`, `shell`, and `write` tools. The `write` permission covers `tasks.md`
only — the agent prompt says "only write to tasks.md". It may not modify source files.


## 14. Test plan summary

### 14.1 New tests in `tests/pages.test.js`

- `stationCheckPage('')` → valid 40×25, row 24 Fastext links present.
- `stationCheckPage('', 'NO MATCH', '')` → row 9 contains error text in red.
- `stationCheckPage('', '', 'Atlantic Av-Barclays Ctr')` → last station shown.
- `didYouMeanPage(['A', 'B', 'C'])` → valid 40×25, 3 items numbered on rows 5–7.
- `stationResultPages()` with OUT fixture → verdict band on row 4 is red band, Fastext[0][1] === 320.
- `stationResultPages()` with STEP-FREE fixture → verdict band is green, Fastext[0][1] === 310.
- `stationResultPages()` with NO LIFTS fixture → row 6 contains "NO ELEVATOR DATA".
- `stationResultPages()` with >3 equipments → ≥2 subpages, continuation marker present.
- All 330 pages valid 40×25 (buffer dimensions).

### 14.2 New tests in `tests/data.test.js`

- `normaliseStation('74 Street Broadway')` → `'74 street broadway'`
- `normaliseStation('Herald Sq')` → `'herald square'`
- `normaliseStation("W 4 St-Wash Sq")` → `'w 4 street wash square'`
- `matchStation('jackson hts', eq)` → returns `['Jackson Hts-Roosevelt Av']` (or similar)
- `matchStation('herald sq', eq)` → returns `['34 St-Herald Sq']`
- `matchStation('xyz notastation', eq)` → returns `[]`
- `matchStation('', eq)` → returns `[]`
- `stationStatus('1 Av', ene, eq)` → (with OUT fixture) verdict `'LIFT OUT'`, ≥1 equipment.
- `stationStatus('Atlantic Av-Barclays Ctr', ene, eq)` → (step-free fixture) `'STEP-FREE NOW'`.
- `stationStatus('nonexistent station', ene, eq)` → verdict `'NO LIFTS LISTED'`.

### 14.3 New tests in `tests/teletext.test.js` or `tests/pages.test.js`

(Transcript function — Req 2.4, 3.1, 3.2)

- `pageTranscript(blankPage())` → `''` (empty string).
- `pageTranscript(indexPage())` → contains `'NEWS'` and `'SUBWAY'`, no codes 0x00–0x1F.
- Concealed cell: `pageTranscript(page)` with `reveal=false` → cell text absent; with
  `reveal=true` → present.
- Double-height row: transcript reads the row once; the continuation row is not duplicated.
- Mosaic cells: transcript contains no mosaic glyph text.
- Fast-check (property): `FOR ANY page buffer`, transcript has at most 23 lines and no
  control codes.
- Transcript of 320 page → non-empty string (confirms it works on real pages).
- Transcript does not change between two calls with the same page (pure, deterministic).

### 14.4 New tests in `tests/property.test.js`

```
FOR ANY page buffer (40×25 filled with random 7-bit codes):
  t = pageTranscript(page)
  ASSERT: every character in t has codepoint >= 0x20
  ASSERT: t.split('\n').length <= 23
  ASSERT: t does not contain mosaic glyph characters (0x20-0x3F and 0x60-0x7F in mosaic context)
```

Use `fc.array(fc.array(fc.integer({min:0, max:0x7f}), {minLength:40, maxLength:40}), {minLength:25, maxLength:25})`.

### 14.5 New tests in `tests/magazine.test.js`

- `resolvePage(330, feeds)` offline → `r.input === 'station'`, `r.pages.length === 1`, valid buffer.
- `r.live === true` (330 starts in prompt mode, not feed-dependent).
- Add 330 to the `'routing resolves every advertised page offline'` list.

### 14.6 E2E additions in `tools/e2e.mjs`

- Navigate to 330; assert the page renders without error.
- Type a station name, press Enter; assert the prompt page changes (input text visible).
- Navigate to 330 offline (fixture); assert `RECORDED FEED` text is on a result page.
- Assert the transcript region `#transcript` exists and is non-empty on page 100.
- Assert the transcript region `#transcript` is non-empty on page 320.
- Assert the transcript region does **not** change between two frame ticks 600 ms apart
  (flash should not trigger a transcript update).
- Assert `canvas.aria-label` contains the page number.


## 15. Fixture: `fixtures/station-check.json`

Built from the live feeds read on 2026-12-03. Use only the minimum fields the adapter needs.
All field values are verbatim from the live feed; no dates are fabricated.

**Station 1 — "34 St-Penn Station" (A/C/E/1/2/3) — LIFT OUT.**
Two ADA elevators were currently out of service on 2026-12-03.
`eq` records: EL226 ("Uptown C/E to mezzanine") and EL228 ("Mezzanine to downtown C/E").
`ene` records:
- EL228, `isupcomingoutage: "N"`, outagedate `"12/03/2026 08:24:00 AM"`,
  estimatedreturntoservice `"12/03/2026 11:00:00 PM"`, reason `"Under Investigation"`.
- EL226, `isupcomingoutage: "N"`, outagedate `"11/25/2026 06:21:00 AM"`,
  estimatedreturntoservice `"12/04/2026 11:00:00 PM"`, reason `"Repair"`.
- EL228, `isupcomingoutage: "Y"`, outagedate `"12/10/2026 03:00:00 AM"`,
  estimatedreturntoservice `"12/10/2026 06:00:00 AM"`, reason `"Maintenance"`.
- EL226, `isupcomingoutage: "Y"`, outagedate `"12/10/2026 11:30:00 PM"`,
  estimatedreturntoservice `"12/11/2026 01:00:00 AM"`, reason `"Maintenance"`.

**Station 2 — "1 Av" (L train) — STEP-FREE NOW (all elevators in service).**
`eq` records: EL292 ("Street to 8 Av-bound platform") and EL293 ("Street to Brooklyn-bound
platform"), both from live feed, ADA=Y, isactive=Y, alternativeroute present.
`ene` records: none — no entries in the live feed for EL292 or EL293.

**Station 3 — "Jackson Hts-Roosevelt Av" (E/F/M/R/7) — PLANNED CLOSURE.**
`eq` records: EL421 ("Manhattan-bound E/F/M/R to E/F/M/R/7 mezzanines") and EL422
("Mezzanine to Queens-bound E/F/M/R").
`ene` records: four entries, all `isupcomingoutage: "Y"`:
- EL421, outagedate `"12/21/2026 10:00:00 PM"`, ERT `"12/22/2026 06:00:00 AM"`, reason `"Maintenance"`.
- EL422, outagedate `"12/21/2026 10:00:00 PM"`, ERT `"12/22/2026 06:00:00 AM"`, reason `"Maintenance"`.
- EL421, outagedate `"01/22/2027 10:00:00 PM"`, ERT `"01/23/2027 06:00:00 AM"`, reason `"Maintenance"`.
- EL422, outagedate `"01/22/2027 10:00:00 PM"`, ERT `"01/23/2027 06:00:00 AM"`, reason `"Maintenance"`.

All text values are verbatim from the live feed. No field values are fabricated.


## 16. Data flow summary

```
user types query
      │
matchStation(query, eq) ──────────────────────────────────────► 0 matches → error on prompt
                                                              ► 2+ matches → DID YOU MEAN page
                                                              ► 1 match   → resolveStation()
                                                                                │
stationStatus(name, ene, eq) ◄──────────────────────────────────────────────────┘
      │
  { equipments[], verdict, detourSubpageIndex }
      │
stationResultPages() ──────────────────────────────────────────► 330 subpages
      │                                                           fastext red → 320[subpageIndex]
      │
localStorage.setItem('p100_last_station', name)


nyct_ene.json  ──► stationCheck loader ──────────────────────────────────► stationStatus()
nyct_ene_equipments.json  ──► (same loader, parallel fetch)  ──────────► stationStatus()
                                   │
                              falls back to
                          fixtures/station-check.json
                          
page buffer ──────────────────────────────────────────────────► pageTranscript() ──► #transcript
```

## 17. Field names relied on

Taken from live feeds on 2026-12-03:

**`nyct_ene_equipments.json`:** `station`, `equipmentno`, `equipmenttype`, `serving`, `ADA`,
`isactive`, `shortdescription`, `alternativeroute`, `nextadanorth`, `nextadasouth`.

**`nyct_ene.json`:** `station`, `equipment`, `equipmenttype`, `serving`, `ADA`, `outagedate`,
`estimatedreturntoservice`, `reason`, `isupcomingoutage`.

**`nyct_ene_upcoming.json`:** same schema as `nyct_ene.json`.
