# Thermal Taxi — climb free in rising air, 3 sorties

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/moraclem/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/moraclem/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Entered in the make.fun bounty: https://make.fun/bounty/best-flight-game-20261219-1200

You fly a little cream-and-red air taxi over one farmed valley. Fuel is
money, and the engine drinks it — but the valley breathes. Warm columns of
rising air stand over the sunlit fields, marked by glowing hoops and
circling swifts. Ride one and you climb for free with the throttle shut.
Stray low over the cold river and the sinking air drags you toward the
water. Every sortie is the same decision in a new shape: burn fuel, or
borrow the sky.

## The three sorties

1. **Ring Run** — thread six fare rings down the valley, then land home.
2. **Thermal Courier** — photo-pass three beacon farms low and slow on a
   short tank. The thermals are not optional.
3. **Ridge Rescue** — circle the stranded hiker camp, then grease a
   precision landing inside the painted box.

Score pays for gates flown, time to spare, fuel unburned, an unbent
airframe and a feather touchdown. Stall her, overspeed her, arrive steep
or wingtip-first and the valley lets you know exactly what happened.

## Controls

- **W / S** — throttle up / down (the lever stays where you leave it)
- **Mouse** or **arrow keys** — steer; **A / D** — bank
- **1 / 2 / 3** — pick a sortie on the board
- **C** — chase / cockpit camera · **P** — pause · **M** — mute · **R** — restart

Instruments are always lit: airspeed and altitude tapes, a compass ribbon,
throttle / fuel / hull gauges, vertical speed, and a readout of the air
itself — thermal lift, sinking river air, or still. Sound is synthesised
in the browser: engine thrum, wind rush, gate chimes. No audio files, no
network, no build step.

## Run it

Serve the `game/` folder with any static server, or from the repo root:

```
node serve.ts
```

then open the local address it prints. `node main.ts` writes the hand-in
bundle (game, screenshots, dossier) to `MAKEFUN_OUTPUT_DIR` or `/output`.

## Source layout

- `game/src/world.js` — the seeded valley: terrain, river, thermals, props
- `game/src/flight.js` — throttle, bank, stall, fuel, damage, landings
- `game/src/missions.js` — the three sorties and their scoring
- `game/src/render.js` — chase-camera 3D projection on a 2D canvas
- `game/src/hud.js` — instruments, objective banner, menu and fare screens
- `game/src/input.js` — named flight actions from keyboard and mouse
- `game/src/audio.js` — synthesised engine, wind and chimes
- `game/src/main.js` — fixed-step loop and sortie flow

Screenshots in `screenshots/` are real renders of the game (cover first:
banking for Ring 2 with the thermal column inside the hoop).

MIT licensed. Original names, art and sound; built for this bounty.
