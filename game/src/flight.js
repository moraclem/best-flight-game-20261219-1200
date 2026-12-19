// The taxi's flight model: throttle, bank, stall and the rising air.
// Fixed-step friendly — main.js calls stepFlight at a steady 120 Hz.

import { terrainHeight, airLift, RUNWAY } from './world.js';

export const STALL_KT = 42;
export const VNE_KT = 168; // never-exceed speed: past it the airframe complains

export function freshPlane() {
  return {
    x: 0, y: terrainHeight(0, -190) + 3, z: -190,
    heading: 0, pitch: 0, roll: 0,
    speed: 0,            // knots, shown on the tape
    throttle: 0,         // 0..1
    vy: 0,               // vertical speed, m/s
    fuel: 100, hull: 100,
    onGround: true, stalled: false, liftNow: 0, windNow: 0,
    touchdownSink: 0, crashed: false, crashReason: '',
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// One physics step. `act` is the input actions; `events` collects one-shot
// happenings (stall warning, touchdown, crash) for sound and banners.
export function stepFlight(p, act, dt, time, events) {
  // Throttle lever moves at a human rate and stays where it is left.
  p.throttle = clamp(p.throttle + act.throttleRate * dt * 0.55, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;

  // Bank answers quickly at speed, sluggishly when slow; it self-levels.
  const authority = clamp(p.speed / 64, 0.3, 1);
  const targetRoll = act.roll * 0.95;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * (act.roll ? 3.8 : 1.7)) * authority
    + (act.roll ? 0 : -p.roll * dt * 0.4);

  // Pitch: pull to climb, but the wing only bites above the stall.
  const targetPitch = act.pitch * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.6) * authority;
  p.stalled = !p.onGround && p.speed < STALL_KT;
  if (p.stalled) {
    p.pitch -= dt * 0.55; // nose drops on its own: the classic warning
    if (!p.wasStalled) events.push('stall');
  }
  p.wasStalled = p.stalled;

  // Turning comes from bank, tighter when slow, wider when fast.
  if (!p.onGround) {
    p.heading += Math.sin(p.roll) * dt * clamp(52 / Math.max(30, p.speed), 0.35, 1.15);
  } else if (p.speed > 8) {
    p.heading += act.roll * dt * 0.35; // nose-wheel steering on the strip
  }

  // Speed: engine thrust against drag, gravity along the flight path, and a
  // drag penalty for steep bank so turns cost energy the pilot must repay.
  const thrust = p.throttle * 46;
  const drag = 0.0016 * p.speed * p.speed + Math.abs(Math.sin(p.roll)) * 6;
  const gravityAlong = -Math.sin(p.pitch) * 26;
  p.speed = clamp(p.speed + (thrust - drag + gravityAlong) * dt, 0, 210);
  if (p.speed > VNE_KT && !p.onGround) {
    p.hull -= dt * 2.2; // overspeed shakes rivets loose
    if (!p.wasOverspeed) events.push('overspeed');
  }
  p.wasOverspeed = p.speed > VNE_KT;

  // Fuel burn follows the throttle; gliding in a thermal is nearly free.
  p.fuel = Math.max(0, p.fuel - dt * (0.12 + p.throttle * p.throttle * 0.85));

  // Valley wind: a slow gusting crosswind the pilot must crab against.
  p.windNow = Math.sin(time * 0.11) * 4 + Math.sin(time * 0.043 + 2) * 3;

  const ms = p.speed * 0.514; // knots to m/s
  const lift = p.onGround ? 0 : airLift(p.x, p.y, p.z);
  p.liftNow = lift;
  const climb = Math.sin(p.pitch) * ms * (p.stalled ? 0.25 : 1)
    + lift - (p.stalled ? 7 : 0) - Math.max(0, 46 - p.speed) * 0.06;
  p.vy = p.onGround ? 0 : climb;

  p.x += (Math.sin(p.heading) * Math.cos(p.pitch) * ms + p.windNow * 0.35) * dt;
  p.z += Math.cos(p.heading) * Math.cos(p.pitch) * ms * dt;
  p.y += p.vy * dt;

  // Ground contact: runway, meadow or hillside each read differently.
  const ground = terrainHeight(p.x, p.z);
  const onStrip = Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 + 6
    && Math.abs(p.z - RUNWAY.z) < RUNWAY.length / 2;
  if (p.y <= ground + 3) {
    const sink = p.vy;
    if (p.onGround) {
      p.y = ground + 3;
      if (p.speed > 58 && p.pitch > 0.06) { p.onGround = false; events.push('liftoff'); }
    } else {
      p.touchdownSink = sink;
      const gentle = sink > -4.2 && Math.abs(p.roll) < 0.45 && p.speed < 105;
      if (onStrip && gentle) {
        p.onGround = true; p.y = ground + 3; p.pitch = 0; p.roll *= 0.4;
        events.push('touchdown');
      } else if (!onStrip && gentle && p.speed < 72 && ground < 200) {
        p.onGround = true; p.y = ground + 3; p.hull -= 12;
        events.push('rough-landing');
      } else {
        p.crashed = true; p.hull = Math.min(p.hull, 18);
        p.crashReason = sink <= -4.2
          ? 'You arrived too steep — flare earlier and let her settle.'
          : Math.abs(p.roll) >= 0.45
            ? 'A wingtip caught first. Wings level before touchdown.'
            : 'Too fast for the ground you chose. Slow to taxi speed first.';
        events.push('crash');
      }
    }
  } else if (p.y > ground + 14) {
    p.onGround = false;
  }

  // Rolling resistance and braking with S at idle.
  if (p.onGround) {
    p.speed = Math.max(0, p.speed - dt * (act.throttleRate < 0 ? 16 : 3.5));
    p.pitch *= 1 - dt * 3;
  }
  if (p.hull <= 0 && !p.crashed) {
    p.crashed = true;
    p.crashReason = 'The airframe gave up. Ease off in dives and mind the hills.';
    events.push('crash');
  }
  return p;
}

// Heading in degrees for the compass tape, 0 = north (down the valley, +z).
export function headingDeg(p) {
  return ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
}

// Bearing and range from the plane to a target, for the objective arrow.
export function bearingTo(p, t) {
  const dx = t.x - p.x, dz = t.z - p.z;
  const dist = Math.hypot(dx, dz, (t.y ?? p.y) - p.y);
  let rel = Math.atan2(dx, dz) - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { dist, rel };
}
