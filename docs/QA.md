# QA log: Page 100

## Automated (Fri Nov 27 2026, ~7:20 PM EST)
- `npm test`: **39/39** unit tests (decoder attributes, edit.tf hash round-trip, feed adapters on fixtures, page geometry, magazine routing).
- `node tools/e2e.mjs`: **30/30** checks in Chrome with live feeds.
- `node tools/e2e.mjs --offline`: **30/30** with every third-party request blocked (fixtures + RECORDED FEED label).

## Automated after the Kiro phase-2 run (Fri Nov 27 2026, ~11:35 PM EST)
- `npm run lint`: 0 problems (`--max-warnings=0`).
- `npm test`: **58/58** (adds 4 fast-check properties, 666/801 builder and routing tests).
- `node tools/e2e.mjs`: **39/39** live; `--offline`: **39/39** (adds 666 and 801 checks).

## Review pass 1: visuals and behaviour
| Issue found | Fix |
|---|---|
| Index descriptions cut off at col 40 | Shortened copy, `fit()` guard in tests |
| Subway bullets broke into several colour bands | One band per line group; header fit to 21 chars |
| Weather icon had a blank row | Double height hides the next row (as on air): moved temp to row 4, icon to row 6 |
| Rounded bezel clipped the clock | Bezel padding |
| TV overflowed short laptop screens | Width tied to viewport height |
| Empty toast visible | Hidden unless active |
| City cursor `_` showed as `-` (English G0 has `#` at 0x5F) | Cursor uses a solid block |
| Elevator page Fastext "NEXT 310" pointed at itself | Now HISTORY 500 |

## Review pass 2: robustness and editor
| Issue found | Fix |
|---|---|
| Typing 888 straight after a city search timed out | Navigation token drops stale loads; keypad digits buffered while searching; Esc leaves the city prompt |
| Painting sixels in a text row drew `■` and `/` glyphs (alpha mode) | Painting an alpha cell now inserts the selected mosaic colour code in the free cell to its left; new e2e check |
| Demo outro had a placeholder repo URL | Replaced with "KIROWEEN 2026 · OPEN SOURCE · MIT" |

## Manual checks
- Keyboard-only and remote-only navigation, phone width (390px, no horizontal overflow), reduced motion.
- Video: 2:05 (re-recorded after the Kiro run), narration level mean -22 dB / peak -4 dB, no third-party music or logos.

## Phase 2 QA passes (after the Kiro run)
| Pass | Issue found | Fix |
|---|---|---|
| 1 (rendered in Chrome) | Page 666 hold-mosaic figure and bars used codes 0x40-0x5F (blast-through letters), so the screen showed `U`, `D` and arrows instead of blocks | Fixed in Kiro session 6 with valid sixel codes; new unit test fails on any 0x40-0x5F cell inside a mosaic run |
| 1 | Page 801 headlines cut mid-word at 36 characters | Word-boundary cut with `...`; new test |
| 1 | `tests/pages.test.js` imported an unused `decodeRow` (lint error) | Import removed |
| 2 | 801 was unreachable from the index | Kiro session 7 added an 801 row to index 100 (666 stays hidden); test added |
| 2 | Spec said "HN comment titles" but there is no comment feed in `data.js` | Requirement 3 amended to "headlines" (note in the spec) |
