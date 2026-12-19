# makefun-sky-courier
[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/ammyxxx/makefun-sky-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/ammyxxx/makefun-sky-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

**Sky Courier — Lantern Run**, a complete original flight game for the make.fun
"best flight game" bounty. Fly the evening mail through glowing lantern rings
over a river valley — fields, a lit town, snowy peaks — then land on the home
runway before dark.

- 3 missions (Dawn Post / River Letters / Summit Mail) with wind, fuel, hull,
  stall behaviour and a timed score
- Chase view with the aircraft in frame, lit instrument panel: speed,
  altitude, heading, compass, throttle, fuel and hull
- Keyboard + mouse: mouse steers, W/S throttle, arrows pitch/bank, A/D bank,
  Shift boost, Space brake, P pause, R restart, M menu
- Win / lose / crash / timeout endings, restart, synthesized engine and chime
  sounds, zero network requests, no libraries

Play: serve `game/` with any static server and open `index.html`
(`?demo=1` runs an autopilot attract mode).
Hand in: `MAKEFUN_OUTPUT_DIR=out node main.ts` (Node 22+).
