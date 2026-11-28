# SUBMISSION: Kiroween 2026 · "Page 100: teletext, resurrected"

**Status (Fri Nov 27, 2026, ~11:40 PM ET):** repo PUBLIC at https://github.com/mogzz2008/page100 (MIT, `/.kiro` at root and committed, not gitignored), LIVE at https://mogzz2008.github.io/page100/. The Kiro phase-2 run is DONE (Kiro CLI, 7 sessions, logs in `docs/kiro-sessions/`, summary in `docs/KIRO.md`) and the write-up below is filled from it. Local: lint 0 warnings, 58/58 unit, 39/39 E2E live and 39/39 offline. NOT uploaded to YouTube and NOT submitted to Devpost: those are the remaining steps below.

| | |
|---|---|
| Hackathon | Kiroween 2026, https://kiroween.devpost.com/ |
| Deadline | **Fri Dec 4, 2026, 5:00 PM EST** (2:00 PM PT). No extensions. |
| Category | **Resurrection** (bring a dead technology back) |
| Bonus categories to tick | **Best Student Project** (Resurrection), **Best Demo**, Social Blitz (optional), Blog (optional) |
| Prizes | Overall $30,000 / $20,000 / $10,000 · Best Resurrection $5,000 · Best Student Project $1,500 (+1-yr Kiro Pro Max) per category · Best Demo $1,000 · Blog: 2,000 Kiro credits · Social Blitz: 3-mo Kiro Pro+ |
| Eligibility | Age of majority, teams up to 3; must be **built using Kiro**, repo public on **GitHub** with OSI license and `/.kiro` at root (not gitignored) |
| Local build | `/workspace/kiroween-page100/` (git repo, `main`, MIT) |
| Video | `/workspace/kiroween-page100/demo.mp4`: 2:05 (re-recorded after the Kiro run: adds P666 and P801, current test counts), 1280x720, edge-tts narration (under the 3:00 limit); not committed (gitignored), upload to YouTube |

## Remaining steps to submit (yours)
1. Check the repo About box shows MIT and the topics `kiroween`, `teletext`, and that `.kiro/` is visible at the repo root.
2. Upload `demo.mp4` to YouTube as **Public** (title: "Page 100: teletext, resurrected (Kiroween 2026)"); keep it under 3:00.
3. Devpost form: category **Resurrection**; GitHub URL; live URL https://mogzz2008.github.io/page100/; YouTube URL; paste the copy below (the "How we used Kiro" section is final and must match `docs/KIRO.md`).
4. Disclose pre-existing/third-party work (rules, "New Projects Only"): Bedstead font (public domain, Ben Harris), live data from the Hacker News, MTA, Open-Meteo and Wikipedia APIs. Everything else was written between Oct 30 and Dec 4, 2026.
5. **Best Student Project** (Resurrection): tick it and enter LinkedIn profile URL, student email, year and degree, and school name; the sponsor may ask for proof of current enrollment. Nothing else is required (no extra video or essay).
6. Optional bonuses: **Social Blitz** (post on X, LinkedIn, Instagram or TikTok that STARTS with `#KiroweenHackathon26`, then your favourite thing about Kiro and how it changed how you build; add the post URL) and **Blog** (public post on a third-party platform, mentions Kiroween 2026 and Kiro, add URL; 2,000 Kiro credits to the top 100).
7. Kiro credit request form (optional, 4,000 credits): due Tue Dec 1, 2026, 12:00 PM PT.
8. Submit before **Fri Dec 4, 2026, 5:00 PM EST**. No extensions.

## Devpost fields (paste-ready)

**Project name:** Page 100

**Elevator pitch (≤200 chars):**
Teletext went dark in 2012. Page 100 is a real Level 1 teletext decoder in the browser, back on air with live NYC subway, step-free access, weather and headlines.

**Built with:** javascript, html5, canvas, node.js, kiro, kiro-cli, fast-check, mta-gtfs-rt, open-meteo, hacker-news-api, wikipedia-api, puppeteer, github-pages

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
- **500**: on this day · **600**: mosaic art gallery · **801**: Hacker News headline ticker in boxed subtitle text · **888**: about, with a concealed line (press ?) and a hint to a hidden ghost-story page

- **700**: a page editor with real control codes and sixel painting; pages share as edit.tf-compatible links

If a feed is down, the page falls back to a recorded copy and labels it RECORDED FEED.

## How we built it
Every page is stored the way it was broadcast: 25 rows of 40 seven-bit codes. A decoder applies ETS 300 706 Level 1 rules (set-after colours, set-at New Background and Hold, double height that hides the next row, blast-through capitals, held and separated mosaics, conceal, flash) and draws onto a canvas with Bedstead, a public-domain font traced from the SAA5050 chip. Feed adapters turn MTA, Open-Meteo, Hacker News and Wikipedia JSON into pages through a PageBuilder that refuses to overflow the grid. No build step and no runtime dependencies; 58 unit tests (including property-based tests) and 39 Chrome end-to-end checks, run live and fully offline.

## How we used Kiro
Scope, stated plainly: the decoder, feeds, editor and the `.kiro/` steering, specs, hooks and agent were written first. Phase 2 of the project was then built by running its spec in **Kiro CLI**, task by task. The Kiro session logs are committed in `docs/kiro-sessions/` (see `docs/KIRO.md`).
- **Steering** (`.kiro/steering/`): product, tech and structure docs encode the hard constraints (40x25, 7-bit, English G0, no colour without a control cell). Kiro loaded all three at the start of each of its seven sessions, and every generated page stayed inside the grid.
- **Specs** (`.kiro/specs/`): `page100-magazine` captures phase 1 as EARS-style requirements mapped to design and tasks. `page100-phase2` was implemented in Kiro, one session per task: Kiro wrote fast-check property tests, the page 666 ghost story, its routing and a concealed hint on 888, the page 801 boxed-text ticker, and the e2e extensions, ticking each task off. We changed three things by hand or by review: the spec's "HN comment titles" became "headlines" because the app has no comment feed (Kiro flagged this itself), one unused import was removed for lint, and a Chrome render exposed that Kiro's hold-mosaic codes sat in the blast-through range and drew letters instead of blocks, which we sent back to Kiro as a scoped fix with a regression test. Against vibe coding: each prompt was one numbered task tied to acceptance criteria and a test, so Kiro's own mistakes (a broken first draft of the ticker) and a flaky e2e check were caught by the test run inside the same session. We did not run a controlled comparison.
- **Hooks** (`.kiro/hooks/`): test-on-save ran the unit suite 32 times across the sessions. The geometry-guard ask-agent hook fired 13 times when `pages.js` changed. In the ticker task it fired right after Kiro had saved only an import, and Kiro replied that the hook was right, the builder was not written yet, then finished it. It did not catch a geometry bug by itself: the mosaic bug was caught by rendering the page. fixture-refresh never fired because no session touched `data.js`.
- **Custom agent** (`.kiro/agents/teletext-editor.md`): every phase-2 session ran in Kiro CLI with `--agent teletext-editor`. It built all of phase 2 and followed its own rules (builder tests plus route tests per page, run the unit suite then e2e after each change).
- **Property-based testing**: four fast-check properties (hash round-trip over random 25x40 pages, `decodeRow` always 40 cells with colours 0-7, `textToCodes` always 0x20-0x7F, sixel bits round-trip) ran 200 to 1000 cases each and found nothing: the decoder and hash held. That is a result worth stating: the real bugs were in new rendering code, not in the decoder.
- **IDE vs CLI**: we used Kiro CLI only (no IDE, Web or Crew, and no MCP servers). Steering, `.kiro/hooks` and the custom agent all loaded in the CLI, which let us script one headless session per spec task and keep the logs.

## Challenges we ran into
Teletext's spacing attributes mean a colour change costs a blank cell, and double height silently hides the row beneath, which broke our first weather layout. Painting graphics into a text row produced letters instead of blocks until the editor learned to insert a mosaic control code. Keeping keypad entry correct while slow live feeds were still loading needed a navigation token so stale loads cannot overwrite the page you asked for.

## Accomplishments that we're proud of
It is genuinely compatible: pages made on 700 open in the teletext art community's own editors. The subway and step-free pages are useful every day in Queens.

## What we learned
Constraints are a design tool: 40 columns and 8 colours force a clarity most dashboards never reach.

## What's next for Page 100
More cities' transit feeds, real subtitles from a comment feed, and broadcasting pages to real teletext hardware through a Raspberry Pi inserter.

## Video narration (as recorded in demo.mp4)
See `video/scenes.json`. Scene 9 says phase two was built by running its spec in Kiro's command line; scene 7b shows pages 666 and 801.
