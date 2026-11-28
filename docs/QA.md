# QA log: Page 100

## Automated (Fri Nov 27 2026, ~7:20 PM EST)
- `npm test`: **39/39** unit tests (decoder attributes, edit.tf hash round-trip, feed adapters on fixtures, page geometry, magazine routing).
- `node tools/e2e.mjs`: **30/30** checks in Chrome with live feeds.
- `node tools/e2e.mjs --offline`: **30/30** with every third-party request blocked (fixtures + RECORDED FEED label).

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
- Video: 1:49, narration level mean -22 dB / peak -4 dB, no third-party music or logos.
