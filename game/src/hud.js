// Instruments and screens: lit tapes for speed and altitude, a compass
// ribbon, throttle/fuel/hull gauges, the objective banner and menu cards.
// Everything is drawn on the game canvas so screenshots carry the full HUD.

import { headingDeg, bearingTo, STALL_KT } from './flight.js';
import { MISSIONS, scoreSortie } from './missions.js';

const INK = '#f4ecd8';
const PANEL = 'rgba(16,26,38,0.72)';
const GOLD = '#ffd34d';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = INK, align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px Trebuchet MS, Segoe UI, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(8,14,22,0.65)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

// Vertical tape (airspeed left, altitude right) with the current value boxed.
function tape(ctx, x, y, h, value, step, label, dangerBelow = null) {
  panel(ctx, x, y, 74, h);
  const cy = y + h / 2;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 2, y + 4, 70, h - 8); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const yy = cy - (v - value) * (h / (step * 7));
    ctx.strokeStyle = dangerBelow !== null && v < dangerBelow ? '#ff6a55' : 'rgba(244,236,216,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + 24, yy); ctx.stroke();
    text(ctx, String(v), x + 52, yy + 5, 15, dangerBelow !== null && v < dangerBelow ? '#ff9a86' : INK);
  }
  ctx.restore();
  // Centre value box with a pointer.
  ctx.beginPath();
  ctx.moveTo(x + 74, cy); ctx.lineTo(x + 62, cy - 13); ctx.lineTo(x + 62, cy + 13);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill();
  panel(ctx, x + 4, cy - 17, 58, 34, 6);
  text(ctx, String(Math.round(value)), x + 33, cy + 7, 21, '#ffffff');
  text(ctx, label, x + 37, y + h - 9, 12, '#c9d8e8');
}

function compass(ctx, W, plane) {
  const w = 420, x = W / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 44);
  const hdg = headingDeg(plane);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6, y + 4, w - 12, 36); ctx.clip();
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -90; d <= 90; d += 15) {
    const deg = ((Math.round((hdg + d) / 15) * 15) % 360 + 360) % 360;
    const offset = ((deg - hdg + 540) % 360) - 180;
    const xx = W / 2 + offset * 4.4;
    ctx.strokeStyle = 'rgba(244,236,216,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xx, y + 30); ctx.lineTo(xx, y + 38); ctx.stroke();
    if (names[deg]) text(ctx, names[deg], xx, y + 24, deg % 90 === 0 ? 19 : 14, deg === 0 ? GOLD : INK);
    else if (deg % 30 === 0) text(ctx, String(deg / 10).padStart(2, '0'), xx, y + 24, 13, '#c9d8e8');
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(W / 2, y + 44); ctx.lineTo(W / 2 - 8, y + 34); ctx.lineTo(W / 2 + 8, y + 34);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill();
  panel(ctx, W / 2 + w / 2 - 76, y + 7, 68, 30, 6);
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2 + w / 2 - 42, y + 28, 16, '#ffffff');
}

function gaugeBar(ctx, x, y, w, label, frac, colour, valueText) {
  text(ctx, label, x, y + 13, 13, '#c9d8e8', 'left');
  ctx.beginPath(); ctx.roundRect(x + 86, y, w, 15, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x + 86, y, Math.max(0, Math.min(1, frac)) * w, 15, 5);
  ctx.fillStyle = colour; ctx.fill();
  text(ctx, valueText, x + 92 + w, y + 13, 14, '#ffffff', 'left');
}

export function drawHud(ctx, W, H, state) {
  const { plane, mission, gateIndex, elapsed, banner } = state;
  tape(ctx, 18, H * 0.3, H * 0.4, plane.speed, 20, 'KNOTS', STALL_KT);
  tape(ctx, W - 92, H * 0.3, H * 0.4, Math.max(0, plane.y * 3.28), 200, 'FEET');
  compass(ctx, W, plane);

  // Objective banner under the compass: what, how far, which way.
  const gate = mission.gates[gateIndex];
  const target = gate || { x: 0, y: 30, z: 60, label: 'Home strip' };
  const { dist, rel } = bearingTo(plane, target);
  panel(ctx, W / 2 - 300, 66, 600, 52);
  const goalText = gate
    ? `${mission.name} — ${gate.label}  (${gateIndex + 1}/${mission.gates.length + 1})`
    : `${mission.name} — land home${mission.precision ? ' in the painted box' : ''}`;
  text(ctx, goalText, W / 2, 90, 19, '#ffffff');
  const mins = Math.max(0, Math.floor((mission.timeLimit - elapsed) / 60));
  const secs = Math.max(0, Math.floor((mission.timeLimit - elapsed) % 60));
  const hint = gate
    ? (gate.kind === 'ring' ? 'thread the hoop' : 'low and slow, under 96 kt')
    : 'gentle sink, wings level';
  text(ctx, `${Math.round(dist)} m   ·   ${mins}:${String(secs).padStart(2, '0')} left   ·   ${hint}`,
    W / 2, 111, 13.5, '#c9d8e8', 'center', 400);
  // Direction arrow to the target, swinging with relative bearing.
  ctx.save();
  ctx.translate(W / 2 - 268, 92);
  ctx.rotate(rel);
  ctx.beginPath();
  ctx.moveTo(0, -15); ctx.lineTo(9, 10); ctx.lineTo(0, 4); ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill();
  ctx.restore();

  // Bottom-left gauges: throttle, fuel, hull.
  panel(ctx, 18, H - 118, 330, 100);
  gaugeBar(ctx, 34, H - 104, 150, 'THROTTLE', plane.throttle, '#7fd08a', `${Math.round(plane.throttle * 100)}%`);
  gaugeBar(ctx, 34, H - 74, 150, 'FUEL', plane.fuel / 100,
    plane.fuel < 18 ? '#ff6a55' : '#ffd34d', `${Math.round(plane.fuel)}`);
  gaugeBar(ctx, 34, H - 44, 150, 'HULL', plane.hull / 100,
    plane.hull < 35 ? '#ff6a55' : '#8fc7e8', `${Math.round(plane.hull)}`);

  // Bottom-right: vertical speed + the air itself (thermal lift or sink).
  panel(ctx, W - 348, H - 118, 330, 100);
  const vsFpm = Math.round(plane.vy * 197);
  text(ctx, 'VERT SPEED', W - 332, H - 88, 13, '#c9d8e8', 'left');
  text(ctx, `${vsFpm >= 0 ? '+' : ''}${vsFpm} fpm`, W - 190, H - 88, 19,
    vsFpm >= 0 ? '#9fe8a8' : '#ffb59a', 'left');
  const lift = plane.liftNow;
  const airText = plane.onGround ? 'ON THE STRIP'
    : lift > 1.2 ? `THERMAL LIFT +${lift.toFixed(1)} m/s — FREE CLIMB`
    : lift < -1.2 ? `SINKING AIR ${lift.toFixed(1)} m/s — LEAVE THE RIVER`
    : 'STILL AIR';
  text(ctx, airText, W - 332, H - 58, 15.5,
    lift > 1.2 ? GOLD : lift < -1.2 ? '#ff9a86' : INK, 'left');
  text(ctx, `WIND ${plane.windNow >= 0 ? '→' : '←'} ${Math.abs(plane.windNow).toFixed(0)} m/s cross   ·   ${state.camMode === 'cockpit' ? 'COCKPIT' : 'CHASE'} CAM (C)`,
    W - 332, H - 32, 13.5, '#c9d8e8', 'left', 400);

  // Warnings stack centre-screen, loudest first.
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff5544']);
  if (plane.speed > 168 && !plane.onGround) warnings.push(['OVERSPEED — EASE THE DIVE', '#ff9a3d']);
  if (plane.fuel <= 0 && !plane.onGround) warnings.push(['FUEL EMPTY — GLIDE FOR THE STRIP', '#ff5544']);
  else if (plane.fuel < 15 && !plane.onGround) warnings.push(['LOW FUEL — THERMALS CLIMB FREE', '#ffd34d']);
  if (Math.hypot(plane.x, plane.z) > 4600) warnings.push(['EDGE OF THE VALLEY — TURN BACK', '#ffd34d']);
  warnings.slice(0, 2).forEach(([msg, colour], i) => {
    panel(ctx, W / 2 - 260, H * 0.2 + i * 46, 520, 40);
    text(ctx, msg, W / 2, H * 0.2 + 27 + i * 46, 19, colour);
  });

  if (banner && banner.until > state.time) {
    const fade = Math.min(1, (banner.until - state.time) / 0.5);
    ctx.globalAlpha = fade;
    text(ctx, banner.text, W / 2, H * 0.34, 34, GOLD);
    ctx.globalAlpha = 1;
  }
}

export function drawTitle(ctx, W, H, state) {
  // Dim the live valley behind the menu so the game shows through.
  ctx.fillStyle = 'rgba(10,20,34,0.45)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'THERMAL TAXI', W / 2, H * 0.17, 84, '#ffffff');
  text(ctx, 'climb free in rising air — 3 sorties over one valley', W / 2, H * 0.17 + 44, 24, GOLD, 'center', 400);
  text(ctx, 'Fuel is money. Thermals are free. The river air sinks. Fly the fare, land her gentle.',
    W / 2, H * 0.17 + 78, 17, INK, 'center', 400);

  MISSIONS.forEach((m, i) => {
    const y = H * 0.4 + i * 92;
    const selected = state.menuIndex === i;
    panel(ctx, W / 2 - 400, y, 800, 78, 14);
    if (selected) {
      ctx.beginPath(); ctx.roundRect(W / 2 - 400, y, 800, 78, 14);
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
    }
    text(ctx, `${i + 1}`, W / 2 - 352, y + 52, 36, selected ? GOLD : '#c9d8e8');
    text(ctx, m.name, W / 2 - 310, y + 34, 24, '#ffffff', 'left');
    text(ctx, m.brief, W / 2 - 310, y + 60, 16, '#c9d8e8', 'left', 400);
    text(ctx, `fuel ${m.fuel}`, W / 2 + 368, y + 34, 15, GOLD, 'right');
    if (state.best[i]) text(ctx, `best ${state.best[i]}`, W / 2 + 368, y + 58, 15, '#9fe8a8', 'right');
  });

  text(ctx, 'Press 1 / 2 / 3 or click a sortie   ·   W/S throttle · mouse or ←→↑↓ steer · A/D bank',
    W / 2, H - 74, 17, INK);
  text(ctx, 'C camera · P pause · M mute · R restart sortie', W / 2, H - 46, 15, '#c9d8e8', 'center', 400);
}

export function drawEnd(ctx, W, H, state) {
  ctx.fillStyle = 'rgba(10,20,34,0.52)';
  ctx.fillRect(0, 0, W, H);
  const { mission, plane, won } = state;
  panel(ctx, W / 2 - 330, H * 0.2, 660, H * 0.56, 18);
  if (won) {
    const s = scoreSortie(mission, state);
    text(ctx, 'FARE COLLECTED', W / 2, H * 0.2 + 64, 46, GOLD);
    text(ctx, `${mission.name} — home safe, passengers grinning.`, W / 2, H * 0.2 + 100, 18, INK, 'center', 400);
    const rows = [
      ['Gates flown', s.gateBonus],
      ['Time to spare', s.timeBonus],
      ['Fuel unburned', s.fuelBonus],
      ['Airframe unbent', s.hullBonus],
      ['Feather touchdown', s.softBonus],
    ];
    rows.forEach(([label, val], i) => {
      const y = H * 0.2 + 152 + i * 36;
      text(ctx, label, W / 2 - 240, y, 19, '#c9d8e8', 'left', 400);
      text(ctx, String(val), W / 2 + 240, y, 19, '#ffffff', 'right');
    });
    text(ctx, `SCORE  ${s.total}`, W / 2, H * 0.2 + 152 + rows.length * 36 + 22, 34, GOLD);
  } else {
    text(ctx, plane.crashed ? 'ROUGH ARRIVAL' : 'OUT OF TIME', W / 2, H * 0.2 + 64, 46, '#ff9a86');
    text(ctx, state.loseReason || plane.crashReason, W / 2, H * 0.2 + 112, 19, INK, 'center', 400);
    text(ctx, `Gates cleared: ${state.gatesDone} of ${mission.gates.length}   ·   fuel ${Math.round(plane.fuel)}   ·   hull ${Math.round(plane.hull)}`,
      W / 2, H * 0.2 + 162, 18, '#c9d8e8', 'center', 400);
    text(ctx, 'The valley forgives. The fare does not — fly it again.', W / 2, H * 0.2 + 208, 17, GOLD, 'center', 400);
  }
  text(ctx, 'R fly this sortie again   ·   Enter back to the board', W / 2, H * 0.2 + H * 0.56 - 34, 18, '#ffffff');
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = 'rgba(10,20,34,0.45)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, H * 0.44, 54, '#ffffff');
  text(ctx, 'P resume · R restart sortie · M mute', W / 2, H * 0.44 + 44, 19, INK, 'center', 400);
}
