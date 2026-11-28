# Design: Page 100 magazine

## Architecture
```
feeds (HN, MTA, Open-Meteo, Wikipedia)
   │ raw JSON (or fixture on failure)
   ▼
data.js adapters ──► pages.js builders ──► 25x40 code buffer ──► teletext.decodePage ──► render.js canvas
                                ▲                                   ▲
                         magazine.js (routing, keypad, header) ◄── app.js (keys, remote, editor)
```

## Key decisions
- **Store codes, not styled text.** Pages are what a broadcaster transmitted. This keeps the decoder
  honest, makes edit.tf interop free, and lets tests assert on bytes.
- **Pure builders.** `pages.js` functions receive adapted data and return buffers; no fetch, no DOM.
- **Fastext links travel with the page.** `PageBuilder.links` is attached to the built buffer so the
  remote's coloured buttons and the on-screen row 24 can never disagree.
- **Navigation token.** `goTo` increments a counter; stale animations and fetches bail out.
- **Line page numbers skip 310** (elevator board) via `linePageNumber` / `lineIndexForPage`.

## Error handling
- Fetch timeout 6 s via AbortController; any failure loads `fixtures/<feed>.json` and marks the page RECORDED.
- Geocoding failure keeps the city prompt open with an error row.
- Invalid page hashes fall back to the starter page.

## Testing strategy
- Unit (node:test): decoder attribute semantics, G0 mapping, wrap/fit, sixel round-trip for all 64 patterns,
  hash round-trip on real pages, every adapter against captured fixtures, every page builder's geometry, routing.
- End-to-end (Chrome via puppeteer-core): keypad, fastext, reveal, hold, carousel, city search, editor
  share/restore, phone layout, zero page errors; run live and with all third-party requests blocked.
