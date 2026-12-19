// Thermal Taxi main loop: menu, sortie, pause and fare screens over a
// fixed-step flight simulation. Screenshot staging (?shot=1..4) poses the
// real game state so captures show genuine gameplay.

import { buildProps, buildClouds, terrainHeight, RUNWAY } from './world.js';
import { MISSIONS, missionByIndex, scoreSortie } from './missions.js';
import { freshPlane, stepFlight } from './flight.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawScene } from './render.js';
import { drawHud, drawTitle, drawEnd, drawPause } from './hud.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const input = createInput(canvas);
const audio = createAudio();

const state = {
  mode: 'title', // title | flying | paused | end
  menuIndex: 0,
  mission: MISSIONS[0],
  plane: freshPlane(),
  props: buildProps(),
  clouds: buildClouds(),
  gateIndex: 0, gatesDone: 0, elapsed: 0, time: 0,
  camMode: 'chase', banner: null, won: false, loseReason: '',
  touchdownSink: 0, best: [0, 0, 0], wasInThermal: false, endAt: 0,
};

function banner(text, seconds = 2.6) {
  state.banner = { text, until: state.time + seconds };
}

function startSortie(index) {
  state.mission = missionByIndex(index);
  state.menuIndex = index;
  state.plane = freshPlane();
  state.plane.fuel = state.mission.fuel;
  state.gateIndex = 0;
  state.gatesDone = 0;
  state.elapsed = 0;
  state.won = false;
  state.loseReason = '';
  state.touchdownSink = 0;
  state.mode = 'flying';
  banner(`${state.mission.name} — throttle up with W`, 3.2);
  audio.unlock();
}

function endSortie(won, reason = '') {
  state.won = won;
  state.loseReason = reason;
  state.mode = 'end';
  state.endAt = state.time;
  if (won) {
    const score = scoreSortie(state.mission, state).total;
    const idx = MISSIONS.indexOf(state.mission);
    if (score > state.best[idx]) state.best[idx] = score;
    audio.fanfare();
  } else {
    audio.thud();
  }
}

// Gate checks: rings want the hoop threaded; photo and camp gates want a
// low, slow pass inside their radius — speed discipline, not just arrival.
function checkGate() {
  const gate = state.mission.gates[state.gateIndex];
  const p = state.plane;
  if (!gate || p.onGround) return;
  const d = Math.hypot(p.x - gate.x, p.y - gate.y, p.z - gate.z);
  let cleared = false;
  if (gate.kind === 'ring') {
    cleared = d < gate.r * 0.92;
  } else {
    cleared = d < gate.r && p.speed < 96;
    if (d < gate.r && p.speed >= 96 && !state.warnedFast) {
      banner('Too fast for the shot — slow below 96 kt', 2);
      state.warnedFast = true;
    }
    if (d > gate.r * 1.6) state.warnedFast = false;
  }
  if (cleared) {
    state.gateIndex += 1;
    state.gatesDone += 1;
    audio.gate();
    const next = state.mission.gates[state.gateIndex];
    banner(next ? `${gate.label} ✓ — next: ${next.label}` : `${gate.label} ✓ — bring her home`);
  }
}

function checkLanding(events) {
  const p = state.plane;
  if (events.includes('crash')) {
    endSortie(false, p.crashReason);
    return;
  }
  if (!events.includes('touchdown') && !events.includes('rough-landing')) return;
  state.touchdownSink = p.touchdownSink;
  if (state.gateIndex < state.mission.gates.length) {
    banner('Landed early — the fare is not done. Take off again (W).', 3);
    return;
  }
  if (events.includes('rough-landing')) {
    endSortie(false, 'You put her in a meadow with the fare aboard. The strip was right there.');
    return;
  }
  if (state.mission.precision && !(p.z > 30 && p.z < 145)) {
    endSortie(false, 'Safe, but outside the painted box. Precision was the whole fare.');
    return;
  }
  endSortie(true);
}

function handlePresses(presses) {
  for (const key of presses) {
    if (key === 'm') { audio.toggleMute(); continue; }
    if (state.mode === 'title') {
      if (['1', '2', '3'].includes(key)) startSortie(Number(key) - 1);
      if (key === 'arrowdown') state.menuIndex = (state.menuIndex + 1) % 3;
      if (key === 'arrowup') state.menuIndex = (state.menuIndex + 2) % 3;
      if (key === 'enter' || key === ' ') startSortie(state.menuIndex);
      if (key === 'click') startSortie(state.menuIndex);
    } else if (state.mode === 'flying') {
      if (key === 'p' || key === 'escape') state.mode = 'paused';
      if (key === 'c') state.camMode = state.camMode === 'chase' ? 'cockpit' : 'chase';
      if (key === 'r') startSortie(MISSIONS.indexOf(state.mission));
    } else if (state.mode === 'paused') {
      if (key === 'p' || key === 'escape' || key === 'enter') state.mode = 'flying';
      if (key === 'r') startSortie(MISSIONS.indexOf(state.mission));
    } else if (state.mode === 'end') {
      if (key === 'r') startSortie(MISSIONS.indexOf(state.mission));
      if (key === 'enter' || key === ' ') state.mode = 'title';
    }
  }
}

// Title backdrop: the taxi parked on the strip, valley alive behind the menu.
function poseTitle() {
  state.plane = freshPlane();
  state.plane.heading = 0.5;
  state.plane.x = -14; state.plane.z = -60;
  state.plane.y = terrainHeight(-14, -60) + 3;
  state.mission = MISSIONS[state.menuIndex];
  state.gateIndex = 0;
}

// Deterministic staging for screenshots: real flight state, posed mid-sortie.
function stageShot(n) {
  document.getElementById('hint').style.display = 'none';
  if (n === 1) {
    // Cover: banking toward Ring 2 with the thermal column beyond it.
    startSortie(0);
    const p = state.plane;
    state.gateIndex = 1; state.gatesDone = 1; state.elapsed = 52;
    Object.assign(p, {
      x: 300, y: 238, z: 1080, heading: 0.42, pitch: 0.1, roll: -0.34,
      speed: 96, throttle: 0.72, fuel: 78, hull: 100, onGround: false, vy: 6.5,
      liftNow: 5.8, windNow: 3,
    });
    banner('Ring 1 ✓ — ride the thermal to Ring 2', 99);
  } else if (n === 2) {
    // Courier sortie inside a thermal, fuel low, photo farm ahead.
    startSortie(1);
    state.elapsed = 96;
    Object.assign(state.plane, {
      x: 470, y: 300, z: 980, heading: 0.55, pitch: 0.16, roll: 0.42,
      speed: 74, throttle: 0.18, fuel: 29, hull: 92, onGround: false, vy: 9.4,
      liftNow: 8.6, windNow: -4,
    });
    banner('Engine idle — the thermal is paying', 99);
  } else if (n === 3) {
    // Final approach over the threshold, all gates done.
    startSortie(2);
    state.gateIndex = 2; state.gatesDone = 2; state.elapsed = 171;
    Object.assign(state.plane, {
      x: 165, y: 150, z: -560, heading: -0.24, pitch: -0.08, roll: -0.2,
      speed: 68, throttle: 0.3, fuel: 41, hull: 88, onGround: false, vy: -2.4,
      liftNow: 0.4, windNow: 2,
    });
    banner('Precision box ahead — grease it', 99);
  } else if (n === 4) {
    poseTitle();
    state.mode = 'title';
    state.menuIndex = 0;
    state.best = [2840, 0, 0];
  }
  state.mode = n === 4 ? 'title' : 'flying';
}

const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) stageShot(shot);
else poseTitle();

const STEP = 1 / 120;
let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  state.time += dt;
  handlePresses(input.takePresses());

  if (state.mode === 'flying' && !shot) {
    accumulator += dt;
    const act = input.actions();
    while (accumulator >= STEP) {
      const events = [];
      stepFlight(state.plane, act, STEP, state.time, events);
      state.elapsed += STEP;
      if (events.length) {
        if (events.includes('stall') || events.includes('overspeed')) audio.warn();
        if (events.includes('liftoff')) banner('Airborne — mind the sinking river air', 2.4);
        checkLanding(events);
        if (state.mode !== 'flying') break;
      }
      accumulator -= STEP;
    }
    if (state.mode === 'flying') {
      checkGate();
      const inThermal = state.plane.liftNow > 2.5 && !state.plane.onGround;
      if (inThermal && !state.wasInThermal) {
        audio.thermal();
        banner('Thermal! Climbing free — throttle back and save fuel', 2.4);
      }
      state.wasInThermal = inThermal;
      if (state.elapsed > state.mission.timeLimit) {
        endSortie(false, 'The fare window closed. Thermals are shortcuts — use them.');
      }
      if (state.plane.fuel <= 0 && state.plane.onGround && state.plane.speed < 4
        && state.gateIndex < state.mission.gates.length) {
        endSortie(false, 'Tanks dry on the ground, fare unfinished. Glide the thermals next time.');
      }
    }
  } else if (state.mode === 'title' && !shot) {
    poseTitle();
    state.plane.heading = 0.5 + Math.sin(state.time * 0.07) * 0.16;
  }

  audio.update(state.plane, state.mode === 'flying');
  drawScene(ctx, W, H, state);
  if (state.mode === 'flying' || state.mode === 'paused') drawHud(ctx, W, H, state);
  if (state.mode === 'title') drawTitle(ctx, W, H, state);
  if (state.mode === 'paused') drawPause(ctx, W, H);
  if (state.mode === 'end') { drawHud(ctx, W, H, state); drawEnd(ctx, W, H, state); }
  void RUNWAY;
}

requestAnimationFrame(frame);
