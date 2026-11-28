# Page 100: teletext, resurrected

**Teletext went dark in 2012. Page 100 puts it back on air, with live data.**

Page 100 is a real Level 1 teletext decoder in the browser. Pages are stored the way they were
broadcast (25 rows of 40 seven-bit codes, colour and graphics as spacing attributes), decoded with
the same rules a 1980s TV chip used, and filled with live, keyless feeds:

| Page | What's on |
|---|---|
| **100** | Index with a mosaic-graphics logo |
| **101** | Top 9 headlines (Hacker News), **102–110** one story each |
| **300** | NYC subway status board, worst alert per line, live from MTA GTFS-RT |
| **301–309, 311–312** | Every alert for a line group, paginated into rotating subpages |
| **310** | Step-free watch: elevators and escalators out of service right now |
| **400 / 401** | Weather now + 5 days, for Elmhurst NY or any city you type |
| **500** | On this day, from Wikipedia |
| **600** | Mosaic gallery (2x3 sixel art) |
| **700** | Page editor: type, insert real control codes, paint sixels, share as a link |
| **888** | About, with a concealed line (press `?`) |

Every feed falls back to a recorded copy if the network fails, and the screen says
**RECORDED FEED** instead of pretending.

## Try it

```bash
npm start            # http://localhost:8100/
```
No build step and no runtime dependencies: any static host works (a GitHub Pages workflow is included).

**Keys:** type a page number · `↑`/`↓` step pages · `←`/`→` subpages · `R` `G` `Y` `C` Fastext ·
`?` reveal · `H` hold · `I` index · `Enter` opens the story on page 102–110 · `Esc` leaves the editor.
The on-screen remote does the same with a mouse or a thumb.

## What makes it authentic

- **Spacing attributes**: colour changes are *set-after*, New Background and Hold are *set-at*, so a colour
  change costs a blank cell, just like on air.
- **Double height hides the next row**, mosaic mode lets capitals *blast through*, *hold mosaics* repeats
  the last sixel through control cells, separated graphics leave gutters.
- **English G0 set**: `#` lives at 0x5F and `£` at 0x23. Anything outside the set folds to the nearest glyph.
- **The header** rolls through page numbers while it "waits for your page to come round".
- **Bedstead**, a public-domain outline font traced from the Mullard SAA5050 character generator.
- **edit.tf-compatible links**: pages you make in 700 use the same URL hash format as the teletext art
  community's editors, so they open there too.

## Built with Kiro

The `.kiro/` folder is part of the project:

- `steering/` (product, tech, structure) keeps every change inside Level 1's 40x25 rules.
- `specs/page100-magazine/` is the requirements → design → tasks spec for phase 1 (EARS-style acceptance
  criteria mapped to tasks), and `specs/page100-phase2/` is the next spec (property-based tests, the
  page 666 Kiroween ghost story, a subtitle page).
- `hooks/` runs the unit tests on every save, guards page geometry when `pages.js` changes, and keeps
  fixtures in step with adapters.
- `agents/teletext-editor.md` is a custom agent for building new pages within the constraints.

## Tests

```bash
npm test                         # 39 unit tests (node:test)
node tools/e2e.mjs               # 30 end-to-end checks in Chrome, live feeds
node tools/e2e.mjs --offline     # same checks with every third-party request blocked
```

## Data sources

Hacker News API · MTA GTFS-RT subway alerts and elevator/escalator (ENE) feeds · Open-Meteo forecast and
geocoding · Wikipedia REST "on this day". All keyless and CORS-enabled. Page 100 is not affiliated with
the BBC, ITV, the MTA or any data provider.

## License

MIT. Bedstead font: public domain (Ben Harris).
