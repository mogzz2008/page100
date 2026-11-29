# SUBMISSION: Kiroween 2026 · "Page 100: teletext, resurrected"

**Status:** Code complete and live at https://mogzz2008.github.io/page100/ (source: https://github.com/mogzz2008/page100). Lint 0 warnings, 84 unit + 42 e2e tests passing. Demo video reviewed Nov 29, 2026; not yet uploaded to YouTube or submitted on Devpost.

| | |
|---|---|
| Hackathon | Kiroween 2026, https://kiroween.devpost.com/ |
| Deadline | **Fri Dec 4, 2026, 5:00 PM EST** (2:00 PM PT). No extensions. |
| Category | **Resurrection** (bring a dead technology back) |
| Bonus categories to tick | **Best Student Project** (Resurrection), **Best Demo**, Social Blitz (optional), Blog (optional) |
| Prizes | Overall $30,000 / $20,000 / $10,000 · Best Resurrection $5,000 · Best Student Project $1,500 (+1-yr Kiro Pro Max) per category · Best Demo $1,000 · Blog: 2,000 Kiro credits · Social Blitz: 3-mo Kiro Pro+ |
| Eligibility | Age of majority, teams up to 3; must be **built using Kiro**, repo public on **GitHub** with OSI license and `/.kiro` at root (not gitignored) |
| Local build | `/workspace/kiroween-page100/` (git repo, `main`, MIT) |
| Video | `/workspace/kiroween-page100/demo.mp4`: 2:09 (129.2 s), 1920x1080 at 60 fps, H.264/AAC, -14 LUFS, burned-in captions; narrated in Mohammad's own voice via an F5-TTS clone of his recording (with his consent); includes ~20 s of real Kiro CLI terminal footage; not committed (gitignored), upload to YouTube |

## Remaining steps to submit (yours)
1. Check the repo About box shows MIT and the topics `kiroween`, `teletext`, and that `.kiro/` is visible at the repo root.
2. Upload `demo.mp4` to YouTube as **Public** (title: "Page 100: teletext, resurrected (Kiroween 2026)"); keep it under 3:00.
3. Devpost form: category **Resurrection**; GitHub URL; live URL https://mogzz2008.github.io/page100/; YouTube URL; paste the copy below (the "How we used Kiro" section is final and must match `docs/KIRO.md`).
4. Disclose pre-existing/third-party work (rules, "New Projects Only"): Bedstead font (public domain, Ben Harris), live data from the Hacker News, MTA, Open-Meteo and Wikipedia APIs, and station names from the MTA Subway Stations dataset (data.ny.gov). Everything else was written between Oct 30 and Dec 4, 2026.
5. **Best Student Project** (Resurrection): tick it and enter LinkedIn profile URL, student email, year and degree, and school name; the sponsor may ask for proof of current enrollment. Nothing else is required (no extra video or essay).
6. Optional bonuses: **Social Blitz** (post on X, LinkedIn, Instagram or TikTok that STARTS with `#KiroweenHackathon26`, then your favourite thing about Kiro and how it changed how you build; add the post URL) and **Blog** (public post on a third-party platform, mentions Kiroween 2026 and Kiro, add URL; 2,000 Kiro credits to the top 100).
7. Kiro credit request form (optional, 4,000 credits): due Tue Dec 1, 2026, 12:00 PM PT.
8. Submit before **Fri Dec 4, 2026, 5:00 PM EST**. No extensions.

## Devpost fields (paste-ready)

**Project name:** Page 100

**Elevator pitch (≤200 chars):**
Teletext went dark in 2012. Page 100 is a real Level 1 teletext decoder in the browser, back on air with live NYC subway, step-free access, weather and headlines.

**Built with:** javascript, html5, canvas, node.js, kiro, kiro-cli, mcp, fast-check, mta-gtfs-rt, open-meteo, hacker-news-api, wikipedia-api, puppeteer, github-pages

**Try it out:** https://mogzz2008.github.io/page100/ and https://github.com/mogzz2008/page100

**Video:** YouTube link

**About the project:**

## Inspiration
For thirty years, millions of people checked the news, the weather and whether their train was running by typing three digits on a TV remote. Teletext was fast, calm and readable from across the room, and it was switched off in 2012. Kiroween asked us to resurrect a dead technology, so we brought back the real thing: not a retro skin, but the broadcast format itself, carrying live data a New Yorker actually needs.

## What it does
Page 100 is a teletext service in your browser. Type a page number and the header rolls through pages until yours "comes round".
- **101-110**: live headlines, one story per page
- **300**: NYC subway status from the MTA's live GTFS-RT alerts, worst alert per line; **301-312** every alert for a line in rotating subpages
- **310**: step-free watch, every elevator and escalator out of service right now
- **320**: step-free detours, the MTA's own advice for getting around each broken lift, plus the nearest accessible stations · **321**: planned elevator outages for the days ahead
- **400/401**: weather now and 5 days, for Elmhurst NY or any city you type
- **500**: on this day · **600**: mosaic art gallery · **801**: Hacker News headline ticker in boxed subtitle text · **888**: about, with a concealed line (press ?) and a hint to a hidden ghost-story page

- **700**: a page editor with real control codes and sixel painting; pages share as edit.tf-compatible links

If a feed is down, the page falls back to a recorded copy and labels it RECORDED FEED.

## How we built it
Every page is stored the way it was broadcast: 25 rows of 40 seven-bit codes. A decoder applies ETS 300 706 Level 1 rules (set-after colours, set-at New Background and Hold, double height that hides the next row, blast-through capitals, held and separated mosaics, conceal, flash) and draws onto a canvas with Bedstead, a public-domain font traced from the SAA5050 chip. Feed adapters turn MTA, Open-Meteo, Hacker News and Wikipedia JSON into pages through a PageBuilder that refuses to overflow the grid. No build step and no runtime dependencies; 84 unit tests (including property-based tests) and 42 Chrome end-to-end checks, run live and fully offline.

## How we used Kiro
Scope, stated plainly: the decoder, feeds, editor and the `.kiro/` steering, specs, hooks and agent were written first. Phases 2 and 3 were then built in **Kiro CLI** from their specs, task by task. Every session's terminal recording and Kiro's own session log are committed in `docs/kiro-sessions/`, summarised in `docs/KIRO.md`.
- **Specs** (`.kiro/specs/`): `page100-magazine` captures phase 1 as EARS-style requirements mapped to design and tasks. In phase 2 Kiro implemented a spec one session per task: fast-check property tests, the page 666 ghost story, the 801 boxed-text ticker and e2e extensions. In phase 3 we wrote only the requirements (step-free detours, because page 310 told riders a lift was out but not what to do instead). Kiro read the live MTA feeds, wrote the design and a 15-task plan, and built pages 320 and 321. Our review findings went back to it as new spec tasks (16-19), each with a failing test first.
- **MCP** (`.kiro/settings/mcp.json`): the reference fetch server, limited to the app's five API hosts. Kiro called it 23 times to read the MTA elevator, planned-outage and equipment feeds before writing any adapter, then built the test fixtures from those real responses (we checked every record against the live feed). It also caught its own mistake: its first spec said there were no current outages because a response was truncated. When we pointed that out, it re-read the feed in pages and corrected the design.
- **Hooks** (`.kiro/hooks/`): in phase 3 test-on-save ran 31 times, the geometry guard 7 and keep-fixtures-honest 3, all recorded in Kiro's session logs. The red-to-green in our video is real: the hook reported 52/53 with 1 failing after Kiro put an `await import()` inside a synchronous test. Kiro fixed it and the hook went green. Across phase 2, test-on-save ran 32 times and the geometry guard 13.
- **Custom agent** (`.kiro/agents/teletext-editor.json`): encodes the 40x25 rules and the "builder test plus route test per page" habit, and has the fetch MCP tool. Every phase 2 and 3 session ran with it.
- **Steering** (`.kiro/steering/`): product, tech and structure docs. Kiro loaded all three at the start of every session, and every generated page stayed inside the grid.
- **Against vibe coding:** each prompt was one numbered task tied to acceptance criteria and a test. Kiro's mistakes (a broken first ticker draft, the truncated-feed claim, an import error) were caught by tests or review inside the loop. Not everything was caught: a Chrome render showed bad mosaic codes on 666 (phase 2), and our own real-fixture test found two layout bugs on 320 (phase 3), which we fixed by hand. We did not run a controlled comparison.
- **IDE vs CLI:** we used Kiro CLI only. We did not use the IDE, Web, Crew or Powers. Steering, hooks, the custom agent and MCP all loaded in the CLI, which let us run one headless, recorded session per spec task.

## Challenges we ran into
Teletext's spacing attributes mean a colour change costs a blank cell, and double height silently hides the row beneath, which broke our first weather layout. Painting graphics into a text row produced letters instead of blocks until the editor learned to insert a mosaic control code. Keeping keypad entry correct while slow live feeds were still loading needed a navigation token so stale loads cannot overwrite the page you asked for.

## Accomplishments that we're proud of
It is genuinely compatible: pages made on 700 open in the teletext art community's own editors. The subway and step-free pages are useful every day in Queens.

## What we learned
Constraints are a design tool: 40 columns and 8 colours force a clarity most dashboards never reach.

## What's next for Page 100
More cities' transit feeds, real subtitles from a comment feed, and broadcasting pages to real teletext hardware through a Raspberry Pi inserter.

## Video narration (as recorded in demo.mp4)
The script is `video/scenes.json`. Scene s7 plays 19 seconds of a real Kiro CLI session from `docs/kiro-sessions/phase3/`: Kiro reading the feeds through the fetch MCP server, then the test hook going red and back to green. `video/rebuild.sh edge|clone` rebuilds the video with a different narration voice.
