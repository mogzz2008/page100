# How Kiro was used on Page 100 (with evidence)

**Honest scope.** Phase 1 (the decoder, feed adapters, editor, the `.kiro/` steering, specs, hooks and custom agent, and the
original 39 + 30 tests) was written before any Kiro session. Phase 2 (`.kiro/specs/page100-phase2/`) was implemented in
**Kiro CLI 3.7.0** (`kiro-cli chat --agent teletext-editor --trust-all-tools --no-interactive`, signed in with a Builder ID)
on Fri Nov 27, 2026, one session per task, with the model set to Kiro's default `auto`. The Kiro IDE, Kiro Web and Kiro Crew were not used. Phase 2 used no MCP servers; phase 3 (below) added one.

## What each Kiro session did
| # | Session (Kiro's own title) | Result |
|---|---|---|
| 1 | Implement Property-Based Tests With Fast-Check | `fast-check` added; `tests/property.test.js` with 4 properties (hash round-trip 200 runs over random 25x40 pages, `decodeRow` shape 500, `textToCodes` range 1000, sixel round-trip 200). **No counterexamples**: the decoder and hash held. 42 -> 46 unit tests. |
| 2 | Implement Page 666 Teletext Ghost Story | `ghostStoryPages()` (4 subpages: flash, conceal, separated and hold mosaics) + 2 builder tests. |
| 3 | Implement Page 666 Route With Concealed Hint | `resolvePage(666)` route, off the index, concealed hint line on 888 (number spelled out), 3 routing tests. |
| 4 | Implement Page 801 Subtitle Ticker | `tickerPage()` with Start Box / End Box cells, route 801 with live/recorded fallback, 4 tests. Kiro's first draft of `tickerPage` was broken (a stray `await import`); it spotted and rewrote it. It also saw one e2e check fail, compared against the baseline, re-ran, and traced it to a first-launch timing flake. Used HN **story** headlines because `data.js` has no comment feed (the spec was amended to match). |
| 5 | Implement Task 5: E2E Tests For Pages 666 And 801 | New e2e checks for 666 and 801 (33 -> 39 total); replaced fixed sleeps with `waitForFunction` state waits. 39/39 offline and live. |
| 6 | Fix Mosaic Codes And Ticker Truncation | QA fix (see below): valid sixel codes on 666, word-boundary truncation on 801, 2 regression tests. |
| 7 | Add Page 801 To Index | 801 row on index 100 (666 stays hidden), tests. |

## Hooks (from the session logs)
`hooks.reload.loaded {"read":3,"registered":3}` in every session. Across the 7 sessions the logs record **32** runs of
*Unit tests on save* and **13** runs of the *40x25 geometry guard* (an ask-agent hook), all `completed`.
*Keep fixtures honest* never fired because no session touched `src/data.js`.
In session 4, the geometry guard fired after Kiro had saved `pages.js` with only an import line changed; Kiro answered
"The hook is right to flag this: I only changed the import line, so the builder isn't written yet" and wrote the builder.
The hook did not catch a geometry bug on its own: the 0x40-0x5F mosaic bug in page 666 was found afterwards by rendering
the page in Chrome (QA pass 1) and then fixed by Kiro in session 6.

## Steering and agent
Every session started with the three steering docs (`product.md`, `structure.md`, `tech.md`) included
(`steering_inclusion` events) and the `teletext-editor` agent prompt as the session's agent.

## Evidence in this repo
- `docs/kiro-sessions/task1.txt` ... `task7.txt`: the CLI output of each run, with start/finish timestamps.
- `docs/kiro-sessions/session-*.jsonl`: Kiro's own saved session event logs (messages, tool calls, hook invocations).
- `git log`: one commit per task (`Phase 2 task N (Kiro): ...`).

## Phase 3: step-free detours, built with Kiro CLI and the fetch MCP server (Sat Nov 28, 2026)
Page 310 told riders *that* a lift was out, not what to do instead. The MTA's equipment feed carries the
station's own advice (`alternativeroute`) and the nearest accessible stations, so phase 3 adds **page 320
STEP-FREE DETOURS** (that advice, per outage, with continuation subpages) and **page 321 PLANNED OUTAGES**.

**Who wrote what.** I wrote `.kiro/specs/page100-phase3/requirements.md`. Kiro wrote `design.md` and
`tasks.md` (15 tasks) after reading the live feeds through MCP, then implemented the tasks over six CLI sessions
(8:59-10:02 PM ET). I reviewed each step and sent findings back as spec tasks (16-19) rather than editing its code (the hand edits are listed below).

**MCP server** (`.kiro/settings/mcp.json`): the reference `mcp-server-fetch` (run with `uvx`), auto-approved and
limited by `--allowed-hosts` to the five API hosts the app already uses. Two flags need explaining:
`--allow-private-ips`, because this sandbox's DNS resolves public hosts to a 198.18.x address that the server
otherwise refuses (the host allow-list still applies); and `--ignore-robots-txt`, because the MTA API host answers
`robots.txt` with 403. Kiro called `@fetch/fetch` **23 times** (4 in the spec session, 18 in tasks 1-5, 1 in tasks 6-12)
to read `nyct_ene.json`, `nyct_ene_upcoming.json` and `nyct_ene_equipments.json`, and built the fixtures from
those responses. I checked every fixture record against the live feeds: they are verbatim.

**Agent.** The `teletext-editor` agent moved from Markdown to `.kiro/agents/teletext-editor.json`
(`includeMcpJson: true`, tools `read`, `write`, `shell`, `@fetch`), because Kiro CLI 3.7 did not load MCP servers
for the Markdown agent. Its prompt tells Kiro to load the fetch tool and not to guess field names.

**Hooks, from Kiro's session logs** (`ContextualHookInvoked` events in `docs/kiro-sessions/phase3/*.jsonl`):
*Unit tests on save* ran **31** times, the *40x25 geometry guard* **7** times, and *Keep fixtures honest* **3**
times (it fires on `src/data.js`, which phase 3 touched). The test hook now runs `tools/hook-tests.mjs`, which
also logs each result line, so the demo's terminal footage shows the hook's own pass/fail counts.
The red-to-green moment in the video is real: in the tasks 6-12 session the test hook reported
**52/53, 1 failing** after Kiro used `await import()` inside a synchronous test; Kiro read the failure, moved the
import to the top of the file, and the hook went back to green (76/76 after the new tests). Kiro's own summary of
that session credited the geometry guard with the catch; the log shows it was the test-on-save hook and Kiro's own
test run.

**What I corrected in review.**
- The first spec draft said there were no current outages; Kiro had read a truncated response. I sent it back; Kiro
  re-read the feed in pages (`start_index`) and fixed `design.md`.
- Task 16: page 310 cut off return times after long reasons ("Back 29 NOV 06:0").
- Tasks 17-19, from the rendered screenshots: page 321's fifth entry overprinted the footer, 320's masthead counter
  disagreed with the subpage counter, and 320 cut the "serving" text mid-sentence. Kiro wrote failing tests first and
  fixed all three, then ticked them. Its test for task 19 used a made-up record instead of the real fixture, so I added
  one on the real fixture by hand. It failed and found two layout bugs, which I fixed by hand: continuation subpages
  ran onto row 21 after "...CONTINUED" moved down a row, and "NEXT ADA SOUTH" was written on row 23, where the footer
  then overwrote it. I also made the truncated serving line leave room for "...", since "…" folds to three G0 cells.
- Also by hand, after watching the pages in the video: the feed gives the next accessible station as a station id
  ("NEXT ADA NORTH: 387, 4"), so `src/stations.js` (from the MTA Subway Stations dataset) now names it ("170 St (4)");
  and a trailing "/" in the feed's line lists ("L/N/Q/R/W/") is dropped.
- The session for tasks 8-16 stopped early after starting task 9; a second session (`p3-t9-15`) finished it.

**Result.** Unit tests 58 -> 84 (phase 3 added 26, including a fast-check property that `wrap` never exceeds its
width and never drops a word); e2e checks 39 -> 42, run offline and live; lint 0.

**Evidence:** `docs/kiro-sessions/phase3/` holds each session's terminal recording (`.cast`, asciinema), a text
rendering with start/finish times (`.txt`) and Kiro's saved session log (`.jsonl`). Commits are marked `(Kiro)`.
Still not used: the Kiro IDE, Kiro Web, Crew and Powers.

## After phase 3 (by hand, Dec 3, 2026)

Two small fixes made without Kiro, after a final review: page 320 now says on a long detour's first subpage
that it continues (`DETOUR: (1/2, MORE ON NEXT SUBPAGE)`, and `...CONTINUED (2/2)` on the next), with a new
unit test; and the e2e 666 check holds subpages before stepping through them, because the 9-second auto-rotate
could race it on a busy machine. Unit tests 84 -> 85; e2e 42/42 live and offline.

## Phase 4: station check (330) and a screen you can hear, Kiro CLI (Thu Dec 3, 2026)

**Why.** 310/320/321 list every broken lift in the city; a rider wants *their* station. And Page 100 drew
everything on a `<canvas>`, so a screen reader heard only "Teletext screen". An accessibility service a screen
reader cannot read was not finished.

**Who wrote what.** We wrote `.kiro/specs/page100-phase4/requirements.md` (commit `d98e4a2`). Kiro CLI 3.7.1
(`teletext-editor` agent, model `auto`) wrote `design.md` and `tasks.md`, then its own tooling, then the
features, in seven recorded sessions between 4:43 and 5:46 PM ET (`docs/kiro-sessions/phase4/`, each with
`.cast`, `.txt` and Kiro's `.jsonl`; `tools/kiro-run.sh` records them).

| Session | What Kiro did |
|---|---|
| p4-spec | Read the three ENE feeds through the fetch MCP server (10 calls), wrote an 808-line design and a task plan. |
| p4-spec-review | Our review: its design said *no* lift was out (it had read only the first pages of the feed). Kiro re-read `nyct_ene.json` in pages (8 calls), found 34 current outages, fixed the design, dropped a fabricated fixture date, and reordered the plan so tooling came first. |
| K (tooling first) | Wrote `.kiro/steering/accessibility.md`, the hook `.kiro/hooks/a11y-on-save.json` and a second custom agent, `.kiro/agents/a11y-reviewer.json`. |
| A | Test-first: station-name normaliser and matcher, `stationStatus` (equipment + current + planned outages joined by equipment number), `src/transcript.js` (pure: page buffer to plain text, no mosaics, concealed text only when revealed, double height read once), a fast-check property (no control codes, at most 24 lines), and it ran ahead into the 330 builders and routing. Unit tests 85 -> 118. |
| B | Checked the builders against the plan (already done in A). |
| C | Wired the 330 input mode, the red-key deep link to the matching 320 subpage, `#transcript` (`aria-live="polite"`) and the canvas `aria-label`, updated only on navigation, never from the 500 ms flash/clock frame. |
| D | E2E for 330 and the transcript (42 -> 55 checks). **Stopped mid-session:** the Kiro account hit its monthly usage limit (`UsageLimitReachedError`) during its last e2e run. |

**Hooks, from Kiro's logs** (`ContextualHookInvoked` in `phase4/*.jsonl`): *Unit tests on save* 39 times,
the new *Accessibility tests on save* 15 times (first fired in session A, minutes after Kiro wrote it in K),
the *40x25 geometry guard* 6 and *Keep fixtures honest* 4. The new `accessibility.md` was
included alongside the three original steering docs in every build session after K (A-D, `steering_inclusion` events). None of these hook runs is logged as catching a failure.

**What the limit cost.** The planned last step was Kiro's own `a11y-reviewer` agent reviewing the phase and
writing findings back as tasks for `teletext-editor`. That run failed straight away on the usage limit, so we
reviewed it ourselves and fixed six findings by hand (Session R in `tasks.md`; commits say "by hand"):
the 330 fixture had real equipment ids but paraphrased text, so `tools/build-station-fixture.mjs` now rebuilds
it verbatim from the live feeds; lifts out are listed first; no mid-word cuts; the transcript also updates for
NO MATCH, DID YOU MEAN and carousel rotation; Esc can leave the 330 prompt; and the index was regrouped.

**Result.** Unit tests 85 -> 120 (118 by Kiro, 2 by hand); e2e 42 -> 55 live and 56 offline; lint 0.
Still not used: the Kiro IDE, Kiro Web, Crew and Powers.
