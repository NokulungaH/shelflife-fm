# ShelfLife.fm

[![CI](https://github.com/NokulungaH/shelflife-fm/actions/workflows/ci.yml/badge.svg)](https://github.com/NokulungaH/shelflife-fm/actions/workflows/ci.yml)

Ordinary rooms that don't exist: rain on a tin roof, crickets on a veranda, a
laundromat with one dryer left. Zero commentary.

Live: https://nokulungah.github.io/shelflife-fm/

There are no recordings. The browser makes every sound from noise and simple tones with
the Web Audio API. Plain HTML, CSS and JavaScript, no libraries, no build step.

## Listening

- Pick an object on the shelf, or slide the needle along the edge to fade between rooms.
- It opens on a room that suits your time of day.
- The sleep timer fades out over its last 30 seconds.
- Space plays and stops. Arrow keys on the dial move between rooms.

## Testing

| Layer | What it covers |
| --- | --- |
| Unit (Node) | Room for each hour, equal-power fades, sleep timer |
| Sound (Playwright) | Renders 40 seconds of every room and checks for broken samples, clipping, gaps, sudden bursts and matching loudness |
| Player (Playwright) | Play and stop, objects, dial by mouse and keyboard, sleep timer, saved volume |
| Mobile and accessibility | Phone layout and touch, axe-core WCAG 2.1 A/AA in every room |

## Structure

- `js/core.js`: plain logic, no page or audio
- `js/sound.js`: the rooms
- `js/app.js`: player and controls
