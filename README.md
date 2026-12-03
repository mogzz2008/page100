# Page 100: teletext, resurrected

**Teletext went dark in 2012. Page 100 puts it back on air with live data.**

**Try it live: https://mogzz2008.github.io/page100/** · Kiroween 2026, Resurrection category · MIT

<p align="center"><img src="docs/media/page100.gif" width="460" alt="Typing 310 on the keypad: the header rolls until page 310 (step-free watch) comes round, the red key opens 320 (the MTA's own step-free detour for a broken lift), then 600 (mosaic gallery)"></p>

One broken elevator can wreck a subway trip if you use a wheelchair, push a stroller or carry a suitcase.
Page 100 shows every lift that is out right now (310), the MTA's own detour around it plus the nearest
accessible stations (320), and the closures planned for the days ahead (321), on a screen you can read from
across the room.

Page 100 is a real Level 1 teletext decoder in the browser. Pages are stored the way they were
broadcast (25 rows of 40 seven-bit codes, colour and graphics as spacing attributes), decoded with
the same rules a 1980s TV chip used, and filled with live, keyless feeds:

<p align="center"><img src="docs/media/pages.jpg" alt="Eight live pages: 300 subway status, 310 step-free watch, 320 step-free detours, 400 weather, 500 on this day, 666 ghost story, 600 mosaic gallery, 801 Hacker News ticker"></p>

| Page | What's on |
|---|---|
| **100** | Index with a mosaic-graphics logo |
| **101** | Top 9 headlines (Hacker News), **102–110** one story each |
| **300** | NYC subway status board, worst alert per line, live from MTA GTFS-RT |
| **301–309, 311–312** | Every alert for a line group, paginated into rotating subpages |
| **310** | Step-free watch: elevators and escalators out of service right now |
| **320** | Step-free detours: the MTA's own advice for each broken lift, plus the nearest accessible stations |
| **321** | Planned elevator outages, with start and return dates |
| **330** | Station check: type your station, see every lift there (in service, out with return time, planned closure); red key opens its detour on 320 |
| **400 / 401** | Weather now + 5 days, for Elmhurst NY or any city you type |
| **500** | On this day, from Wikipedia |
| **600** | Mosaic gallery (2x3 sixel art) |
| **700** | Page editor: type, insert real control codes, paint sixels, share as a link |
| **801** | Subtitle ticker: Hacker News headlines in boxed text (Start Box / End Box) |
| **888** | About, with a concealed line (press `?`) |
| ??? | A hidden ghost-story page. Press `?` on 888 for the hint. |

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

## Screen readers

The canvas is mirrored into a visually hidden `aria-live="polite"` transcript of the page on air (mosaics
omitted, concealed text only after reveal, double height read once), and the canvas `aria-label` names the
page and subpage ("Page 330, station check, 1 of 3"). It updates on navigation, subpage and reveal changes,
never on the clock or flash, so a screen reader is not flooded. Press `H` to hold a rotating page.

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

Phase 1 (decoder, feeds, editor, steering, specs, hooks, agent) was written before any Kiro session.
Phases 2, 3 and 4 were built in Kiro CLI (phase 4 ended early on Kiro's monthly usage limit; the review fixes after that were by hand). Details and evidence: [`docs/KIRO.md`](docs/KIRO.md).

The `.kiro/` folder is part of the project:

- `steering/` (product, tech, structure) keeps every change inside Level 1's 40x25 rules.
- `specs/page100-magazine/` is the requirements → design → tasks spec for phase 1 (EARS-style acceptance
  criteria mapped to tasks). `specs/page100-phase2/` (property-based tests, the page 666 ghost story,
  the 801 subtitle ticker, e2e extensions) was implemented task by task with **Kiro CLI** using the
  `teletext-editor` agent; the session transcripts are in `docs/kiro-sessions/` (see `docs/KIRO.md`).
  `specs/page100-phase3/` (step-free detours 320 and planned outages 321) was designed and built by Kiro CLI
  from requirements we wrote, reading the live MTA feeds through the fetch MCP server.
- `settings/mcp.json` configures that fetch MCP server, limited to the app's five API hosts.
- `hooks/` runs the unit tests on every save, guards page geometry when `pages.js` changes, and keeps
  fixtures in step with adapters. All three loaded and fired in the Kiro CLI runs.
- `agents/teletext-editor.json` is a custom agent (with the fetch MCP tool) for building new pages within the constraints.

## Tests

```bash
npm test                         # 120 unit tests (node:test), incl. fast-check property tests
node tools/e2e.mjs               # 55 end-to-end checks in Chrome, live feeds (56 offline)
node tools/e2e.mjs --offline     # same checks with every third-party request blocked
```

## Data sources

Hacker News API · MTA GTFS-RT subway alerts and elevator/escalator (ENE) outage, planned-outage and equipment feeds · Open-Meteo forecast and
geocoding · Wikipedia REST "on this day". All keyless and CORS-enabled. Station names for "next accessible station" come from the
MTA Subway Stations dataset (data.ny.gov), bundled as `src/stations.js`. Page 100 is not affiliated with
the BBC, ITV, the MTA or any data provider.

## License

MIT. Bedstead font: public domain (Ben Harris).
