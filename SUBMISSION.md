# SUBMISSION: Kiroween 2026 · "Page 100: teletext, resurrected"

**Status (Fri Nov 27, 2026, ~10:35 PM ET):** repo PUBLIC at https://github.com/mogzz2008/page100 (MIT, `/.kiro` at root), LIVE at https://mogzz2008.github.io/page100/ (Pages via Actions: lint 0 warnings + 42/42 unit in CI). Local: 42/42 unit, 33/33 E2E live and 33/33 offline, live-URL check desktop + 390 px phone with 0 console errors. Added muted-by-default Web Audio (remote clicks, search tick, page-found chime) with a SOUND toggle. NOT uploaded to YouTube and NOT submitted to Devpost: the Kiro phase-2 run (needs his Kiro login) comes first, then re-record the demo (it predates the sound toggle), pass videoReview, upload, and submit.

| | |
|---|---|
| Hackathon | Kiroween 2026, https://kiroween.devpost.com/ |
| Deadline | **Fri Dec 4, 2026, 5:00 PM EST** (2:00 PM PT). No extensions. |
| Category | **Resurrection** (bring a dead technology back) |
| Bonus categories to tick | **Best Student Project** (Resurrection), **Best Demo**, Social Blitz (optional), Blog (optional) |
| Prizes | Overall $30,000 / $20,000 / $10,000 · Best Resurrection $5,000 · Best Student Project $1,500 (+1-yr Kiro Pro Max) per category · Best Demo $1,000 · Blog: 2,000 Kiro credits · Social Blitz: 3-mo Kiro Pro+ |
| Eligibility | Age of majority, teams up to 3; must be **built using Kiro**, repo public on **GitHub** with OSI license and `/.kiro` at root (not gitignored) |
| Local build | `/workspace/kiroween-page100/` (git repo, 1 commit on `main`, MIT) |
| Video | `/workspace/kiroween-page100/demo.mp4`: 1:49, 1280x720, edge-tts narration (under the 3:00 limit) |

## ⚠ Before you submit: the Kiro step (required, ~45-60 min)
The rules require a project *built using Kiro*, and judges score "how thoroughly the project uses Kiro" (20%).
The app code and the `.kiro/` steering, specs, hooks and agent were written on the box **without** a Kiro
login, so the write-up below must not claim Kiro wrote phase 1. Do the phase-2 spec in Kiro for real, then
finish the write-up from what actually happened:

1. Install Kiro (IDE from https://kiro.dev, or the CLI already on the box at `~/.local/bin/kiro-cli`).
2. Sign in: `kiro-cli login --use-device-flow` (Builder ID, Google or GitHub).
3. Open the folder in Kiro. Steering, hooks and the custom agent load from `.kiro/`.
4. Run the spec `.kiro/specs/page100-phase2/` task by task (fast-check property tests, page 666 ghost story,
   page 801 subtitles, e2e extensions). Let the test-on-save hook run. Commit after each task.
5. Re-run `npm test` and `node tools/e2e.mjs`; optionally re-record with `node tools/record-demo.mjs`
   (after `cd video && /workspace/tts-venv/bin/python tts.py`) if you want P666 in the video.
6. Fill in the [bracketed] parts of the "How we used Kiro" section below.

## Logins needed
GitHub (public repo), Kiro (device flow), YouTube (public upload), Devpost (Hoquemohammad2008@gmail.com).
For Best Student Project: your LinkedIn URL, student email, year and degree, school name.

## Publish steps (yours)
1. Create a public GitHub repo `page100`, then `git remote add origin … && git push -u origin main`.
   Add topics `kiroween`, `teletext`; check "MIT" shows in About.
2. Settings → Pages → Source: GitHub Actions. The included workflow tests then deploys; app URL becomes
   `https://<your-user>.github.io/page100/`.
3. Upload `demo.mp4` to YouTube as **Public**, title: "Page 100: teletext, resurrected (Kiroween 2026)".
4. Fill the Devpost form with the copy below.

## Devpost fields (paste-ready)

**Project name:** Page 100

**Elevator pitch (≤200 chars):**
Teletext went dark in 2012. Page 100 is a real Level 1 teletext decoder in the browser, back on air with live NYC subway, step-free access, weather and headlines.

**Built with:** javascript, html5, canvas, node.js, kiro, mta-gtfs-rt, open-meteo, hacker-news-api, wikipedia-api, puppeteer, github-pages

**Try it out:** `https://<your-user>.github.io/page100/` and `https://github.com/<your-user>/page100`

**Video:** YouTube link

**About the project:**

## Inspiration
For thirty years, millions of people checked the news, the weather and whether their train was running by typing three digits on a TV remote. Teletext was fast, calm and readable from across the room, and it was switched off in 2012. Kiroween asked us to resurrect a dead technology, so we brought back the real thing: not a retro skin, but the broadcast format itself, carrying live data a New Yorker actually needs.

## What it does
Page 100 is a teletext service in your browser. Type a page number and the header rolls through pages until yours "comes round".
- **101-110**: live headlines, one story per page
- **300**: NYC subway status from the MTA's live GTFS-RT alerts, worst alert per line; **301-312** every alert for a line in rotating subpages
- **310**: step-free watch, every elevator and escalator out of service right now
- **400/401**: weather now and 5 days, for Elmhurst NY or any city you type
- **500**: on this day · **600**: mosaic art gallery · **888**: about, with a concealed line (press ?)
- **700**: a page editor with real control codes and sixel painting; pages share as edit.tf-compatible links

If a feed is down, the page falls back to a recorded copy and labels it RECORDED FEED.

## How we built it
Every page is stored the way it was broadcast: 25 rows of 40 seven-bit codes. A decoder applies ETS 300 706 Level 1 rules (set-after colours, set-at New Background and Hold, double height that hides the next row, blast-through capitals, held and separated mosaics, conceal, flash) and draws onto a canvas with Bedstead, a public-domain font traced from the SAA5050 chip. Feed adapters turn MTA, Open-Meteo, Hacker News and Wikipedia JSON into pages through a PageBuilder that refuses to overflow the grid. No build step and no runtime dependencies; 39 unit tests and 30 Chrome end-to-end checks, run live and fully offline.

## How we used Kiro
- **Steering** (`.kiro/steering/`): product, tech and structure docs encode the hard constraints (40x25, 7-bit, English G0, no colour without a control cell), so every generated page stays broadcast-legal.
- **Specs** (`.kiro/specs/`): `page100-magazine` captures phase 1 as EARS-style requirements mapped to design and tasks; `page100-phase2` [was implemented task by task in Kiro: describe what Kiro generated, what you changed, and how it compared to vibe coding].
- **Hooks** (`.kiro/hooks/`): test-on-save runs the unit suite on every save; geometry-guard [asks the agent to check page geometry when pages.js changes: what it caught]; fixture-refresh keeps fixtures in step with adapters.
- **Custom agent** (`.kiro/agents/teletext-editor.md`): [which app you ran it in and what it built].
- **Property-based testing**: [what fast-check found in the decoder or hash round-trip, if anything].
- [IDE vs CLI: what you used and how they differed.]

## Challenges we ran into
Teletext's spacing attributes mean a colour change costs a blank cell, and double height silently hides the row beneath, which broke our first weather layout. Painting graphics into a text row produced letters instead of blocks until the editor learned to insert a mosaic control code. Keeping keypad entry correct while slow live feeds were still loading needed a navigation token so stale loads cannot overwrite the page you asked for.

## Accomplishments that we're proud of
It is genuinely compatible: pages made on 700 open in the teletext art community's own editors. The subway and step-free pages are useful every day in Queens.

## What we learned
Constraints are a design tool: 40 columns and 8 colours force a clarity most dashboards never reach.

## What's next for Page 100
More cities' transit feeds, a subtitles page (801), and broadcasting pages to real teletext hardware through a Raspberry Pi inserter.

## Video narration (as recorded in demo.mp4)
See `video/scenes.json`. Scene 9 describes the `.kiro` folder neutrally and does not claim Kiro wrote the code.
