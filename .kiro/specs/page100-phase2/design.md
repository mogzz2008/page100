# Design: Page 100 phase 2

- Property tests use `fast-check` as a devDependency; generators: `fc.array(fc.array(fc.integer({min:0,max:127}),{minLength:40,maxLength:40}),{minLength:25,maxLength:25})`.
- Page 666 is a pure builder in `pages.js` returning subpages; routing adds `if (n === 666)` in `magazine.js`.
- Boxed subtitles use Start Box / End Box (0x0B / 0x0A); the renderer treats them as spaces at Level 1.
