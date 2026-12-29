# CLAUDE.md: ShelfLife.fm

- Plain HTML, CSS and vanilla JavaScript. No frameworks or build step; npm packages are only for tests.
- Relative paths only. Wall colours and fonts are variables in `css/styles.css`.
- All sound is generated. Never describe it as live, recorded or from real places.
- After changing a room, re-measure it (`tests/e2e/measure.js`) and update `TRIM` in `js/sound.js`.
- Keep `noindex` and `robots.txt` until the owner asks for the site to be public in search.
- When CSS or JS changes, raise the `?v=` number on all four links in `index.html`, or returning visitors get old files with the new page.
