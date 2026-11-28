# How Kiro was used on Page 100 (with evidence)

**Honest scope.** Phase 1 (the decoder, feed adapters, editor, the `.kiro/` steering, specs, hooks and custom agent, and the
original 39 + 30 tests) was written before any Kiro session. Phase 2 (`.kiro/specs/page100-phase2/`) was implemented in
**Kiro CLI 3.7.0** (`kiro-cli chat --agent teletext-editor --trust-all-tools --no-interactive`, signed in with a Builder ID)
on Fri Nov 27, 2026, one session per task, with the model set to Kiro's default `auto`. The Kiro IDE, Kiro Web and Kiro Crew were not used. No MCP servers were configured.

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
