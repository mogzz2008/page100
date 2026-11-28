---
inclusion: always
---
# Tech

- Vanilla ES modules, no framework, no build step. The repo must run from any static host.
- Rendering: one <canvas>, Bedstead (public-domain SAA5050 outlines) for alphanumerics, sixels drawn as rects.
- Pure modules (`teletext.js`, `hash.js`, `data.js`, `pages.js`, `magazine.js`) never touch the DOM.
  Only `render.js` and `app.js` may.
- Every feed adapter takes raw JSON and returns plain data, so it can be tested with a fixture.
- Tests: `node --test tests/*.test.js` (unit) and `node tools/e2e.mjs [--offline]` (Chrome).
- Feeds must be keyless and CORS-enabled: Hacker News Firebase API, MTA GTFS-RT JSON alerts and ENE,
  Open-Meteo (+ geocoding), Wikipedia REST on-this-day.
- Never exceed 40 columns or 25 rows; builders clip, tests assert it.
