# Implementation plan: Page 100 magazine (phase 1)

- [x] 1. Teletext core
  - [x] 1.1 Page buffer, English G0 mapping and folding of non-G0 characters (Req 1.6)
  - [x] 1.2 Level 1 row decoder with set-at / set-after attributes, hold mosaics, double-height suppression (Req 1.1-1.5)
  - [x] 1.3 Sixel encode/decode and bitmap-to-mosaic converter
  - [x] 1.4 PageBuilder with clipping and Fastext link metadata (Req 5.1)
- [x] 2. edit.tf-compatible hash encode/decode (Req 4.3, 4.4)
- [x] 3. Feeds
  - [x] 3.1 Adapters: HN, MTA alerts -> line status, MTA ENE outages, Open-Meteo, Wikipedia (Req 3.1, 3.2)
  - [x] 3.2 Live loader with 6 s timeout, fixture fallback and LIVE/RECORDED flag (Req 3.3)
- [x] 4. Pages: 100, 101-110, 300, 301-312, 310, 400, 401, 500, 600, 700, 888, not-in-transmission
- [x] 5. Magazine controller: keypad state machine, page stepping, search animation, header row (Req 2.1, 2.2, 2.5)
- [x] 6. Canvas renderer with flash, conceal/reveal, separated mosaics, double height
- [x] 7. App glue: keyboard, remote, Fastext, hold, carousel, city search, navigation token (Req 2.3, 2.4, 2.6, 3.4, 3.5)
- [x] 8. Editor: control-code toolbar, sixel paint mode, share link, restore from hash (Req 4.1-4.4)
- [x] 9. Tests: unit suite and Chrome end-to-end (live + offline) (Req 5.2)
