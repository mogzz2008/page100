# Requirements: Page 100 phase 3, step-free detours (implemented with Kiro CLI + the fetch MCP server)

Why: page 310 tells a wheelchair user, a parent with a stroller or anyone with a suitcase *that* an
elevator is out. It does not tell them *what to do instead*. The MTA publishes that advice (an
accessible alternative route and the next accessible stations) in its keyless ENE equipment feed,
`nyct%2Fnyct_ene_equipments.json`, alongside the outage feeds. Phase 3 puts it on air.

### Requirement 1: Page 320, step-free detours
**User story:** As a rider who cannot use stairs, I want to know how to get around a broken elevator
before I reach the station.

#### Acceptance criteria
1. Page 320 SHALL show one subpage per ADA elevator that is out of service now (not upcoming),
   joined to its equipment record by equipment number.
2. Each subpage SHALL show the station and lines, what the elevator serves, when it is expected
   back, the MTA's alternative route as word-wrapped text (never split a word, never exceed 40
   columns or the rows available), and the next accessible stations in each direction when known.
3. WHEN an outage has no equipment record or no alternative route, the subpage SHALL say so and
   point to the next accessible stations or to page 310, instead of leaving the space blank.
4. WHEN no ADA elevator is out, page 320 SHALL show a single "every lift is running" page.
5. Subpages SHALL rotate like every other carousel, ordered by station name.
6. WHEN the alternative route is longer than one subpage can hold, it SHALL continue on the next
   subpage (marked as a continuation), never silently truncated mid-advice.

### Requirement 2: Page 321, planned elevator outages
**User story:** As a rider planning the week, I want to see which lifts are scheduled to close.

#### Acceptance criteria
1. Page 321 SHALL list upcoming ADA elevator outages from the ENE upcoming feed, soonest first,
   with station, lines and the start and return times, paginated into subpages.

### Requirement 3: Wiring
1. Page 310 Fastext SHALL link to 320 (DETOURS) and 321 (PLANNED). Pages 320 and 321 SHALL link back to 310.
2. Both pages SHALL fall back to recorded fixtures offline and say RECORDED FEED, like every other feed.

### Requirement 4: Real data, honest fixtures
1. Adapter field names SHALL come from the live feeds, read through the `fetch` MCP server, not from memory.
2. New fixtures SHALL be trimmed copies of the live feeds (only the equipment referenced by the fixture outages).

### Requirement 5: Tests
1. Unit tests for both adapters and both builders (40x25 clipping, Fastext links, empty states).
2. A fast-check property: FOR ANY alternative-route text, the wrapped lines are each at most the
   column budget AND joining them gives back every word in order.
3. E2E checks that 320 and 321 render live and offline, and that 310's Fastext reaches them.
