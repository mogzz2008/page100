---
inclusion: always
---
# Accessibility rules for Page 100

These rules apply to every session that modifies `src/app.js`, `index.html`, or any page builder.

## Canvas

The `<canvas id="screen">` element MUST carry an `aria-label` attribute that names the page
currently on air. The label MUST include the page number, a human-readable title where one is
known, and the subpage position when the page has more than one subpage (e.g.
`"Page 320, step-free detours, 3 of 21"`). Update the label after every navigation.

## Live region

The app MUST maintain a visually hidden element with `role="region"` and `aria-live="polite"`
(id `transcript`) that contains a plain-text transcript of the current page. Update it after
every navigation that changes visible page content:

- After `goTo()` resolves.
- After subpage changes (arrow keys or manual subpage advance).
- After the reveal state changes.
- After a station or city search resolves.

Do NOT update the transcript inside `frame()` (the 500 ms flash/clock tick), and do NOT update
it on clock ticks (the header row is excluded from the transcript anyway).

## Transcript content rules

The transcript MUST be produced by the pure function `pageTranscript(page, { reveal })` in
`src/transcript.js`. It MUST:

- Exclude row 0 (header) and row 24 (Fastext row).
- Skip rows whose first cell has `hidden === true` (double-height continuation rows must be
  read once only, from the content row).
- Omit mosaic cells (`cell.mosaic || cell.heldGlyph`).
- Omit concealed cells when `reveal === false`; include them when `reveal === true`.
- Output a space for control codes (`cell.ch < 0x20`) or the space character (`cell.ch === 0x20`).
- Trim trailing spaces from each row; discard entirely empty rows.
- Join non-empty rows with `\n`.
- Never return a string containing a character with codepoint 0x00–0x1F.
- Never return more than 23 lines.

## Pure module

`src/transcript.js` MUST be a pure ES module with no DOM imports. It MUST be unit-tested in
`tests/teletext.test.js` or a dedicated `tests/transcript.test.js`. A fast-check property test
MUST assert the control-code and line-count invariants for any random 25×40 page buffer.

## Double-height continuation rows

When row n is double-height, row n+1 is a hidden continuation row. The transcript MUST skip
row n+1 entirely. The content of row n is read once.

## Flash

Flash is a visual attribute only. Flash cells MUST be included in the transcript unchanged;
the transcript MUST NOT be updated on flash ticks.

## Page 700 (editor)

Page 700 is out of scope for the live transcript. The editor's own behaviour is not modified.

## Interactive prompt pages

Every interactive prompt page (e.g. page 330 station check, page 401 city search) MUST display
a plain-text description of the expected input on the page itself — visible in rows 1–23 — so
that a screen reader announces what the user should type before they interact with the prompt.
Example: `TYPE YOUR STATION + ENTER` on row 4 of page 330.
