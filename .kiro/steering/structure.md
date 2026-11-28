---
inclusion: always
---
# Structure

| Path | Role |
|---|---|
| `src/teletext.js` | Page buffer, G0 character mapping, Level 1 attribute decoder, sixel helpers, PageBuilder |
| `src/hash.js` | edit.tf-compatible base64url page hashes |
| `src/data.js` | Feed URLs, pure adapters, live-with-fixture loader |
| `src/pages.js` | One pure function per page (data in, 25x40 buffer out) |
| `src/magazine.js` | Page routing, keypad state machine, header row, search animation |
| `src/render.js` | Canvas renderer |
| `src/app.js` | DOM glue: keyboard, remote, editor |
| `fixtures/` | Recorded feeds used offline and in tests |
| `tests/` | node:test unit tests |
| `tools/` | static server, Chrome end-to-end checks, demo recorder |

Page map: 100 index, 101 headlines, 102-110 stories, 300 subway board, 301-309 + 311-312 line
details, 310 elevators, 400 weather, 401 city search, 500 on this day, 600 gallery, 700 editor, 888 about.
