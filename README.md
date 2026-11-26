# Senja Flight

[![Make the best flight game](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/roseszy/senja-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/roseszy/senja-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A sunset island flying game, built for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261126-0057).

Take off from the island strip at golden hour, thread all six glowing rings
around the mountain and the bay, then bring her home with a gentle landing
on the same runway. Throttle discipline matters — fuel burns with every
drop of power — and a hard touchdown ends the sortie.

## Play

Serve `game/` with any static server and open it in desktop Chrome:

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: every file the game loads lives under
`game/`, and all sound is synthesised in code with WebAudio.

## Controls

| Key | Action |
| --- | --- |
| W / S | Throttle up / down |
| ↑ / ↓ | Climb / descend |
| ← / → | Bank left / right |
| Q / E | Rudder |
| C | Chase / cockpit camera |
| B | Brake (on the ground) |
| P | Pause |
| R | Restart |
| M | Sound on / off |
| Mouse drag | Steer |

## Missions

1. **Take off** — reach 60 kt and lift off the runway.
2. **Fly the rings** — pass all six glowing gates in order.
3. **Land** — line up with the runway and touch down gently.

Score: +50 takeoff, +100 per ring, +200 landing, plus fuel and time
bonuses. Running out of fuel, ditching in the sea, or a hard impact ends
the flight.

## Layout

- `game/index.html` — page, import map and HUD layout
- `game/src/config.js` — tuning constants, ring course, palette
- `game/src/random.js` — seeded noise for the island
- `game/src/terrain.js` — island, sea, runway, palms, clouds, sunset sky
- `game/src/aircraft.js` — the prop plane, built from primitives
- `game/src/flight.js` — flight model, missions, fuel, damage, scoring
- `game/src/rings.js` — the glowing ring course and pass detection
- `game/src/input.js` — keyboard and mouse input
- `game/src/audio.js` — synthesised engine, wind and effects
- `game/src/hud.js` — HUD, gauges, artificial horizon, screens
- `game/src/shots.js` — screenshot scenes, autopilot, headless self-test
- `game/src/main.js` — boot, render loop, cameras
- `game/vendor/three.module.min.js` — vendored Three.js (MIT)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` and writes the dossier
- `screenshots/` — real renders of the game in a browser

## License

MIT. Three.js is MIT-licensed, vendored from the official build.
