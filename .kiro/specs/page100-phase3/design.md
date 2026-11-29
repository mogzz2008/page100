# Design: Page 100 phase 3 — step-free detours (pages 320 & 321)

## 1. Live feed field inventory

All field names taken from live responses fetched on 2026-11-27.

### `nyct_ene.json` and `nyct_ene_upcoming.json` — same schema

Both return a plain JSON array. Each element:

| Field | Type | Notes |
|---|---|---|
| `station` | string | Human name, e.g. `"125 St"` |
| `borough` | string | Often empty string |
| `trainno` | string | Slash-separated, e.g. `"A/C/B/D"`. Can be `""` (Staten Island entries). |
| `equipment` | string | Equipment ID, e.g. `"EL142"`. **Join key to equipments feed.** |
| `equipmenttype` | string | `"EL"` (elevator) or `"ES"` (escalator) |
| `serving` | string | Free text describing which level/direction |
| `ADA` | string | `"Y"` or `"N"` |
| `outagedate` | string | `"MM/DD/YYYY HH:MM:SS AM/PM"` |
| `estimatedreturntoservice` | string | Same format; may be absent or stale |
| `reason` | string | e.g. `"Planned Work"`, `"Inspection"`, `"Repair"`, `"Maintenance"`, `"Under Investigation"` |
| `isupcomingoutage` | string | `"Y"` = future; `"N"` = current |
| `ismaintenanceoutage` | string | `"Y"` or `"N"` |

The ENE feed (`nyct_ene.json`) contains **both** current (`isupcomingoutage: "N"`) and upcoming
(`isupcomingoutage: "Y"`) outages in one array. The separate `nyct_ene_upcoming.json` appears to be
identical in shape and contains the same upcoming entries. Page 321 therefore reads from
`nyct_ene_upcoming.json`; page 320 filters the ENE feed to `isupcomingoutage === "N"`.

### `nyct_ene_equipments.json` — static equipment directory

Returns a plain JSON array. Each element:

| Field | Type | Notes |
|---|---|---|
| `station` | string | Human name |
| `borough` | string | Often empty |
| `trainno` | string | Slash-separated |
| `equipmentno` | string | Equipment ID, e.g. `"EL142"`. **Join key from outage feed.** |
| `equipmenttype` | string | `"EL"` or `"ES"` |
| `serving` | string | Detailed description |
| `ADA` | string | `"Y"` or `"N"` |
| `isactive` | string | `"Y"` or `"N"` |
| `nonNYCT` | string | `"Y"` or `"N"` |
| `shortdescription` | string | Brief label, e.g. `"Street to Brooklyn-bound platform"` |
| `linesservedbyelevator` | string | Slash-separated |
| `elevatorsgtfsstopid` | string | GTFS stop ID |
| `elevatormrn` | string | MRN number |
| `stationcomplexid` | string | Complex ID |
| `nextadanorth` | string | e.g. `"117, L"` or `"148, A, C / 389, B, D"`. Empty string when none known. |
| `nextadasouth` | string | Same format |
| `redundant` | number | 0 or 1 |
| `busconnections` | string | Comma-separated bus routes; empty string when none |
| `alternativeroute` | string | Full prose detour advice. Can be multi-paragraph (`\n\n` separated). Can be empty string. |

**Join:** `outage.equipment === equipment_record.equipmentno`

The equipments feed is the only source of `alternativeroute`, `nextadanorth`, `nextadasouth`, and
`shortdescription`. It is static (not time-varying), so it may be fetched once and cached for the
session, or included in a single combined fixture.


## 2. Adapters

### 2.1 `elevatorDetours(eneRaw, equipmentsRaw)` → array of detour objects

Filter `eneRaw` to `isupcomingoutage === "N"` **and** `ADA === "Y"` **and** `equipmenttype === "EL"`.
Build a Map from the equipments array: `key = equipmentno, value = equipment_record`.
For each filtered outage, join on `equipment → equipmentno`:

```
{
  station:        outage.station,          // "125 St"
  lines:          outage.trainno,          // "A/C/B/D"
  equipment:      outage.equipment,        // "EL142"
  serving:        outage.serving,          // "Mezzanine to downtown platform"
  back:           outage.estimatedreturntoservice,
  reason:         outage.reason,
  altRoute:       eq?.alternativeroute ?? '',  // may be empty
  nextNorth:      eq?.nextadanorth ?? '',
  nextSouth:      eq?.nextadasouth ?? '',
  shortDesc:      eq?.shortdescription ?? '',
  hasEquipRecord: eq !== undefined,
}
```

Sort by `station` alphabetically. No equipment record and no `alternativeroute` are both valid
states that the builder must handle (Req 1.3).

### 2.2 `upcomingOutages(upcomingRaw)` → array of upcoming-outage objects

Filter `upcomingRaw` to `ADA === "Y"` **and** `equipmenttype === "EL"` (upcoming feed already has
`isupcomingoutage === "Y"` for all entries, but filter defensively). Sort by `outagedate`
ascending (soonest first, Req 2.1).

```
{
  station:    record.station,
  lines:      record.trainno,
  equipment:  record.equipment,
  serving:    record.serving,
  start:      record.outagedate,
  back:       record.estimatedreturntoservice,
  reason:     record.reason,
}
```

### 2.3 `wrapAlt(text, width)` — word-wrap helper

Already have `wrap(text, width)` in `teletext.js`. The phase 3 adapters use it directly.
The property test (Req 5.2) will verify it on the `alternativeroute` field specifically.


## 3. `makeFeeds` additions in `src/data.js`

Add two new URL constants to `SOURCES`:

```js
elevatorEquipments: 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2Fnyct_ene_equipments.json',
elevatorUpcoming:   'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2Fnyct_ene_upcoming.json',
```

Add two new loaders to the object returned by `makeFeeds`:

```js
detours: () => load('detours',
  async () => {
    const [ene, eq] = await Promise.all([
      getJSON(SOURCES.elevators, fetchImpl, timeoutMs),
      getJSON(SOURCES.elevatorEquipments, fetchImpl, timeoutMs),
    ]);
    return { ene, eq };
  },
  'detours.json',
  ({ ene, eq }) => elevatorDetours(ene, eq)
),
upcoming: () => load('upcoming',
  () => getJSON(SOURCES.elevatorUpcoming, fetchImpl, timeoutMs),
  'upcoming.json',
  upcomingOutages
),
```

The fixture `detours.json` is a single object `{ ene: [...], eq: [...] }` where `ene` holds only
the outage records used by the fixture and `eq` holds only the matching equipment records.
`upcoming.json` is a plain array matching the structure of `nyct_ene_upcoming.json`.


## 4. Fixtures

### `fixtures/detours.json`

Built from the live feeds. The `ene` array: pick 2–3 current outages (`isupcomingoutage: "N"`,
`ADA: "Y"`, `equipmenttype: "EL"`) from the live ENE feed. Include one that has a populated
`alternativeroute` and one whose equipment record either has no `alternativeroute` or is absent,
so that both builder branches are exercised. The `eq` array: only the equipment records whose
`equipmentno` matches one of those outage `equipment` values, plus one record with
`alternativeroute: ""` to test the fallback branch. Trim all prose to real live values; no invented text.

### `fixtures/upcoming.json`

Pick 3–5 entries from the live upcoming feed (`isupcomingoutage: "Y"`, `ADA: "Y"`,
`equipmenttype: "EL"`), soonest `outagedate` first. These are plain objects with the outage fields
listed in §2.2.


## 5. Page layouts

Row 0 is the header (written by `magazine.js`). Row 24 is Fastext. The builder may use rows 1–23.
Double height on row n hides row n+1, so double-height mastheads occupy rows 1–2 and row 3 is free.

### 5.1 Page 320 — step-free detours

#### 5.1a Normal subpage (one outage, one equipment record, one altRoute ≤ 15 wrapped lines)

```
Row  1   [masthead DH] STEP-FREE DETOURS     1/N  (cyan/blue)
Row  2   [masthead continuation — hidden by DH]
Row  3   blank
Row  4   STATION NAME (yellow, fit 24)   LINES (cyan, right-aligned, fit 12)
Row  5   serving description (white, wrap 38)
Row  6   serving line 2 if needed (white)
Row  7   BACK: <shortDate>   REASON: <reason>  (cyan)
Row  8   blank
Row  9   DETOUR: (green header)
Row 10   alt route line 1 (white, wrap 38)
Row 11   alt route line 2
  ...    (up to row 20 for alt route text, 11 lines maximum on this subpage)
Row 21   blank (or last alt line)
Row 22   NEXT ADA NORTH: <nextNorth> (cyan, fit 38, omit row if empty)
Row 23   NEXT ADA SOUTH: <nextSouth> (cyan, fit 38, omit row if empty)
Row 24   [Fastext: DETOURS 310 | PLANNED 321 | SUBWAY 300 | INDEX 100]
```

If `altRoute` is empty and there is no equipment record: row 9 reads
`NO DETOUR INFO - SEE P.310` in yellow.
If equipment record exists but `altRoute` is empty: row 9 reads
`NO ALT ROUTE PROVIDED` in yellow; still show nextNorth/nextSouth if present.

Column budget for all text: 38 chars (cells 0–37; cell 38 reserved for safe margin, 39 for
the renderer).

#### 5.1b Continuation subpage (overflow from 5.1a when altRoute > 11 wrapped lines)

Continuation subpages carry the same station/equipment header on rows 4–7, then
`...CONTINUED` on row 8 in magenta, then the remaining wrapped lines from row 9 onward.
They are marked `1a/1`, `2a/2`, etc. in the masthead counter — implemented by expanding
`N` in the subpage array: each logical outage produces one or more physical subpages.

Practical cap: `alternativeroute` in the live feed runs to ~400 characters. At 38-column wrap
that is ~12–14 lines. With header on rows 4–7 and the DETOUR label on row 9, the first
subpage fits 11 lines (rows 10–20). A second subpage (rows 9–20 = 12 lines) covers any
overflow. So at most 2 physical subpages per outage in practice; the builder must handle
arbitrarily many.

#### 5.1c Empty state (no current ADA elevator outages, Req 1.4)

Single subpage:
```
Row  1–2  masthead STEP-FREE DETOURS
Row  4    [green] EVERY LIFT IS RUNNING.
Row  5    [white] No ADA elevator outages right now.
Row  7    [cyan]  Check back for the latest status.
Row 24    [Fastext: ELEVATORS 310 | PLANNED 321 | SUBWAY 300 | INDEX 100]
```

### 5.2 Page 321 — planned elevator outages

Paginate upcoming outages, 5 per subpage (3 rows each: station+lines, serving, start→back).

```
Row  1–2  masthead PLANNED OUTAGES      1/N  (yellow/blue)
Row  3    blank
Row  4    HDR: STATION          LINES    START   (white underline row)
Row  5    <station> (yellow, fit 22)  <lines> (cyan, fit 8)  <shortDate(start)> (white, fit 8)
Row  6    serving description, wrap 37 (white)
Row  7    BACK: <shortDate(back)>   REASON (cyan)
Row  8    blank
Row  9–11 second entry
Row 12–14 third entry
Row 15–17 fourth entry
Row 18–20 fifth entry
Row 21    blank
Row 22    <count> PLANNED ADA ELEVATOR OUTAGES (cyan)
Row 23    [footer: LIVE/RECORDED FEED]
Row 24    [Fastext: ELEVATORS 310 | DETOURS 320 | SUBWAY 300 | INDEX 100]
```

Empty state (no upcoming outages):
```
Row 4   [green] NO PLANNED OUTAGES RIGHT NOW.
```


## 6. Word wrap and continuation logic

`wrap(text, 38)` from `teletext.js` is used for `altRoute` and `serving`. It never splits a word
and never exceeds 38 chars per line (Req 1.2).

The continuation algorithm in `detourPages(detours, live)`:

```
for each detour in detours:
  lines = wrap(detour.altRoute || '', 38)
  headerRows = 5          // rows 4-8 on first sub, rows 4-8 on continuation
  bodyBudget_first = 11   // rows 10-20
  bodyBudget_cont  = 12   // rows 9-20
  if lines.length <= bodyBudget_first:
    emit one subpage
  else:
    emit first subpage with lines[0..10]
    emit continuation subpages with lines[11..] in chunks of bodyBudget_cont
```

Subpage index in the masthead counts logical outages, not physical subpages:
`"OUTAGE 1 OF 3"` or `"1A/3"` for the continuation. The simplest legible label:
first physical subpage shows `"<n>/<total>"`, continuation shows `"<n>+/<total>"`.


## 7. Routing in `src/magazine.js`

Add two cases to `resolvePage`:

```js
if (n === 320) {
  const r = await feeds.detours();
  return { pages: P.detourPages(r.data, r.live), live: r.live };
}
if (n === 321) {
  const r = await feeds.upcoming();
  return { pages: P.upcomingPages(r.data, r.live), live: r.live };
}
```

### 7.1 Fastext wiring

**Page 310** currently: `[['SUBWAY', 300], ['HISTORY', 500], ['WEATHER', 400], ['INDEX', 100]]`
Change to: `[['DETOURS', 320], ['PLANNED', 321], ['SUBWAY', 300], ['INDEX', 100]]` (Req 3.1).

**Page 320**: `[['ELEVATORS', 310], ['PLANNED', 321], ['SUBWAY', 300], ['INDEX', 100]]`
**Page 321**: `[['ELEVATORS', 310], ['DETOURS', 320], ['SUBWAY', 300], ['INDEX', 100]]`


## 8. Tests

### 8.1 `tests/pages.test.js` additions

- `detourPages` with `detours.json` fixture → all subpages valid 40×25.
- `detourPages([])` → single page, green "every lift" message, 4 Fastext links.
- `detourPages` with one outage with long `altRoute` (>11 wrap lines) → ≥2 subpages, continuation
  marker in masthead row 1, text from first subpage + continuation together reconstructs the full
  advice in order.
- `detourPages` with outage missing equipment record → page contains `NO DETOUR INFO`.
- `upcomingPages` with `upcoming.json` fixture → all subpages valid 40×25.
- `upcomingPages([])` → single page, "no planned outages".
- Fastext on 320: links[0][1] === 310, links[1][1] === 321.
- Fastext on 321: links[0][1] === 310, links[1][1] === 320.
- Fastext on 310 (existing test updated): links[0][1] === 320, links[1][1] === 321.
- `elevatorDetours` adapter unit test: filters to current ADA elevators only, joins on
  `equipment`/`equipmentno`, returns `altRoute` from equipment record.
- `upcomingOutages` adapter unit test: filters and sorts by `outagedate` ascending.

### 8.2 `tests/pages.test.js` — existing test update

The `'every page in the magazine is a valid 40x25 buffer'` test must include:
```js
...P.detourPages(elevatorDetours(fx('detours.json').ene, fx('detours.json').eq), false),
...P.detourPages([], true),
...P.upcomingPages(upcomingOutages(fx('upcoming.json')), false),
...P.upcomingPages([], true),
```

### 8.3 `tests/magazine.test.js` additions

- Add `320` and `321` to the `'routing resolves every advertised page offline'` test.
- Assert `r.live === false` for both when using the offline `makeFeeds`.

### 8.4 `tests/property.test.js` additions (Req 5.2)

New property test: `FOR ANY string of words, wrap(text, 38)` satisfies:
1. Every line is ≤ 38 characters.
2. The lines joined by single spaces equal the original text (no words lost or invented).

Use `fc.string({ unit: 'grapheme', minLength: 0, maxLength: 500 })` filtered to words only
(replace multiple spaces with one; trim). The existing `wrap` function from `teletext.js` is
already exported and used here.

### 8.5 `tools/e2e.mjs` additions (Req 5.3)

Extend the existing page loop to include `320` and `321`:
```js
for (const [n, keys] of [..., [320, '320'], [321, '321']]) { ... }
```

Add a check that pressing the red Fastext key on page 310 navigates to 320:
```js
await page.keyboard.type('310'); await settle(310);
await page.click('.fast.red'); await settle(320);
check('310 red fastext goes to 320 (detours)', (await st()).showing === 320);
```


## 9. Data flow summary

```
nyct_ene.json  ──filter isupcomingoutage=N, ADA=Y, EL──► elevatorDetours()
                                                              │
nyct_ene_equipments.json ──index by equipmentno──────────────┘
                                                              │
                                                        detours[]
                                                              │
                                                        detourPages() ──► pages 320+
                                                        
nyct_ene_upcoming.json ──filter ADA=Y, EL──► upcomingOutages() ──► upcomingPages() ──► page 321
```
