// Chase-camera renderer: own 3D projection onto a 2D canvas. Terrain is a
// heightfield of shaded facets; rings, thermals, props and the taxi itself
// are drawn back-to-front in one late-afternoon art style.

import { terrainHeight, facetColour, THERMALS, RUNWAY } from './world.js';

const FOG = [168, 196, 220];

function makeCamera(plane, camMode) {
  const back = camMode === 'cockpit' ? -2 : 36;
  const up = camMode === 'cockpit' ? 2.2 : 12;
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    y: plane.y + up - plane.pitch * 8,
    z: plane.z - Math.cos(plane.heading) * back,
    heading: plane.heading,
    pitch: plane.pitch * 0.55 - 0.045,
    roll: plane.roll * 0.38,
  };
}

// Project a world point; returns null behind the camera.
export function projector(cam, W, H) {
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const sinP = Math.sin(cam.pitch), cosP = Math.cos(cam.pitch);
  const focal = H * 1.08, cx = W / 2, cy = H * 0.46;
  const cosR = Math.cos(cam.roll), sinR = Math.sin(cam.roll);
  return (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const fwd = dx * sinH + dz * cosH;
    const right = dx * cosH - dz * sinH;
    const depth = fwd * cosP + dy * sinP;
    if (depth < 6) return null;
    const vert = dy * cosP - fwd * sinP;
    let sx = (right / depth) * focal;
    let sy = -(vert / depth) * focal;
    const rx = sx * cosR - sy * sinR;
    const ry = sx * sinR + sy * cosR;
    return { x: cx + rx, y: cy + ry, depth, scale: focal / depth };
  };
}

function fogged(rgb, depth, shade = 1) {
  const f = Math.min(0.82, Math.max(0, (depth - 700) / 3400));
  const r = Math.round((rgb[0] * shade) * (1 - f) + FOG[0] * f);
  const g = Math.round((rgb[1] * shade) * (1 - f) + FOG[1] * f);
  const b = Math.round((rgb[2] * shade) * (1 - f) + FOG[2] * f);
  return `rgb(${r},${g},${b})`;
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, W, H, cam, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2e5f96');
  g.addColorStop(0.42, '#6fa8cf');
  g.addColorStop(0.68, '#c3d9e8');
  g.addColorStop(0.8, '#f2d9ae');
  g.addColorStop(1, '#e8c491');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Low sun, fixed in the west so turning swings it across the sky.
  const sunAz = -1.15 - cam.heading;
  const sx = W / 2 + Math.sin(sunAz) * W * 0.72;
  const sy = H * 0.3 - cam.pitch * H * 0.7;
  if (sx > -160 && sx < W + 160) {
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.18, 'rgba(255,220,150,0.55)');
    glow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3cf'; ctx.fill();
  }
  void time;
}

// Heightfield cache: the valley never changes, so each lattice point is
// computed once and reused every frame (no per-frame noise cost).
const heightCache = new Map();
function cachedHeight(x, z) {
  const key = `${x},${z}`;
  let h = heightCache.get(key);
  if (h === undefined) {
    h = terrainHeight(x, z);
    if (heightCache.size > 60000) heightCache.clear();
    heightCache.set(key, h);
  }
  return h;
}

function drawTerrain(ctx, W, H, plane, project) {
  const step = 62, half = 27;
  const cx = Math.round(plane.x / step) * step;
  const cz = Math.round(plane.z / step) * step;
  const grid = [];
  for (let j = -half; j <= half; j++) {
    const row = [];
    for (let i = -half; i <= half; i++) {
      const x = cx + i * step, z = cz + j * step;
      const h = cachedHeight(x, z);
      row.push({ x, z, h, p: project(x, h, z) });
    }
    grid.push(row);
  }
  const quads = [];
  for (let j = 0; j < grid.length - 1; j++) {
    for (let i = 0; i < grid[j].length - 1; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
      if (depth > 3900) continue;
      quads.push({ a, b, c, d, depth });
    }
  }
  quads.sort((q1, q2) => q2.depth - q1.depth);
  for (const q of quads) {
    const mx = (q.a.x + q.c.x) / 2, mz = (q.a.z + q.c.z) / 2;
    const mh = (q.a.h + q.b.h + q.c.h + q.d.h) / 4;
    const slope = Math.max(Math.abs(q.b.h - q.a.h), Math.abs(q.d.h - q.a.h)) / step;
    // Sun from the west: facets tilted that way catch more light.
    const shade = 0.82 + Math.max(-0.25, Math.min(0.3, (q.a.h - q.b.h) / 160));
    const fill = fogged(facetColour(mx, mz, mh, slope), q.depth, shade);
    poly(ctx, [q.a.p, q.b.p, q.c.p, q.d.p], fill);
    ctx.strokeStyle = fill; // seal antialias seams between facets
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  void W; void H;
}

function drawRunway(ctx, project) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
  const y = terrainHeight(0, 0) + 0.6;
  const corners = [
    project(-hw, y, -hl), project(hw, y, -hl),
    project(hw, y, hl), project(-hw, y, hl),
  ];
  if (corners.some((c) => !c)) return;
  poly(ctx, corners, '#3c4148');
  // Edge stripes and centreline dashes, threshold bars at both ends.
  ctx.strokeStyle = 'rgba(245,245,240,0.9)';
  for (const sx of [-hw + 2, hw - 2]) {
    const a = project(sx, y + 0.2, -hl), b = project(sx, y + 0.2, hl);
    if (a && b) {
      ctx.lineWidth = Math.max(1, a.scale * 0.7);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(250,250,246,0.92)';
  for (let z = -hl + 30; z < hl - 20; z += 46) {
    const a = project(-1.4, y + 0.2, z), b = project(1.4, y + 0.2, z);
    const c = project(1.4, y + 0.2, z + 22), d = project(-1.4, y + 0.2, z + 22);
    if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(250,250,246,0.92)');
  }
  for (const zEnd of [-hl + 12, hl - 24]) {
    for (let i = -2; i <= 2; i++) {
      const a = project(i * 8 - 2.4, y + 0.2, zEnd), b = project(i * 8 + 2.4, y + 0.2, zEnd);
      const c = project(i * 8 + 2.4, y + 0.2, zEnd + 12), d = project(i * 8 - 2.4, y + 0.2, zEnd + 12);
      if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(250,250,246,0.95)');
    }
  }
  // Precision box painted mid-strip for the rescue sortie.
  const box = [project(-hw + 5, y + 0.3, 40), project(hw - 5, y + 0.3, 40),
    project(hw - 5, y + 0.3, 130), project(-hw + 5, y + 0.3, 130)];
  if (box.every(Boolean)) {
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(box[0].x, box[0].y);
    box.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath(); ctx.stroke();
  }
  // Apron + windsock pole beside the threshold.
  const sockBase = project(42, y, -150), sockTop = project(42, y + 13, -150);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = Math.max(1, sockBase.scale * 0.35);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const tip = project(42 + 9, y + 12, -150);
    if (tip) {
      ctx.strokeStyle = '#ff7a2f'; ctx.lineWidth = Math.max(2, sockBase.scale * 1.1);
      ctx.beginPath(); ctx.moveTo(sockTop.x, sockTop.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    }
  }
}

function drawProps(ctx, props, plane, project) {
  const visible = [];
  for (const pr of props) {
    const dx = pr.x - plane.x, dz = pr.z - plane.z;
    if (dx * dx + dz * dz > 2400 * 2400) continue;
    const p = project(pr.x, pr.h, pr.z);
    if (p) visible.push({ pr, p });
  }
  visible.sort((a, b) => b.p.depth - a.p.depth);
  for (const { pr, p } of visible) {
    const s = p.scale * pr.s;
    if (s < 0.6) continue;
    if (pr.kind === 'pine') {
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(p.x - s * 0.5, p.y - s * 4, s, s * 4);
      for (let tier = 0; tier < 3; tier++) {
        const w = s * (7 - tier * 1.7), top = p.y - s * (7 + tier * 4.6);
        ctx.beginPath();
        ctx.moveTo(p.x - w / 2, top + s * 6);
        ctx.lineTo(p.x, top);
        ctx.lineTo(p.x + w / 2, top + s * 6);
        ctx.closePath();
        ctx.fillStyle = tier % 2 ? '#2f5d3a' : '#386b42';
        ctx.fill();
      }
    } else if (pr.kind === 'house') {
      const w = s * 17, hgt = s * 8;
      ctx.fillStyle = '#e8dcc4';
      ctx.fillRect(p.x - w / 2, p.y - hgt, w, hgt);
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2 - s * 2, p.y - hgt);
      ctx.lineTo(p.x, p.y - hgt - s * 6);
      ctx.lineTo(p.x + w / 2 + w * 0.08, p.y - hgt);
      ctx.closePath();
      ctx.fillStyle = '#a34a38'; ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(p.x - w * 0.28, p.y - hgt * 0.72, s * 2.6, s * 2.6);
      ctx.fillRect(p.x + w * 0.14, p.y - hgt * 0.72, s * 2.6, s * 2.6);
    } else if (pr.kind === 'hangar') {
      const w = s * 46, hgt = s * 15;
      ctx.fillStyle = '#7d8a96';
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y);
      ctx.quadraticCurveTo(p.x, p.y - hgt * 1.7, p.x + w / 2, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d6a76';
      ctx.fillRect(p.x - w * 0.3, p.y - hgt * 0.95, w * 0.6, hgt * 0.95);
    } else if (pr.kind === 'tower') {
      const w = s * 9, hgt = s * 34;
      ctx.fillStyle = '#d8d2c4';
      ctx.fillRect(p.x - w / 2, p.y - hgt, w, hgt);
      ctx.fillStyle = '#b8452f';
      ctx.fillRect(p.x - w / 2, p.y - hgt * 0.66, w, hgt * 0.14);
      ctx.fillRect(p.x - w / 2, p.y - hgt * 0.34, w, hgt * 0.14);
      ctx.fillStyle = '#31465c';
      ctx.fillRect(p.x - w * 0.72, p.y - hgt - s * 7, w * 1.44, s * 7);
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.arc(p.x, p.y - hgt - s * 3.5, Math.max(1.5, s * 1.6), 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Rising air made visible: stacked glowing hoops climbing the column, with
// two swifts circling inside — the oldest thermal marker there is.
function drawThermals(ctx, plane, project, time) {
  for (const t of THERMALS) {
    const dist = Math.hypot(t.x - plane.x, t.z - plane.z);
    if (dist > 3000) continue;
    const base = terrainHeight(t.x, t.z);
    for (let i = 0; i < 6; i++) {
      const frac = ((time * 0.14 + i / 6) % 1);
      const y = base + 30 + frac * 520;
      const r = t.r * (0.34 + frac * 0.3);
      const pts = [];
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const p = project(t.x + Math.cos(a) * r, y, t.z + Math.sin(a) * r);
        if (p) pts.push(p);
      }
      if (pts.length < 8) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.strokeStyle = `rgba(255,190,70,${0.55 * (1 - frac) + 0.14})`;
      ctx.lineWidth = Math.max(1.6, 130 / Math.max(60, dist) * 2.4);
      ctx.stroke();
    }
    // Circling swifts.
    for (let b = 0; b < 2; b++) {
      const a = time * 0.7 + b * Math.PI;
      const bx = t.x + Math.cos(a) * t.r * 0.42;
      const bz = t.z + Math.sin(a) * t.r * 0.42;
      const by = base + 260 + Math.sin(time * 0.5 + b) * 40;
      const p = project(bx, by, bz);
      if (!p || p.scale < 0.25) continue;
      const w = Math.max(3, p.scale * 7);
      ctx.strokeStyle = 'rgba(40,44,52,0.85)';
      ctx.lineWidth = Math.max(1, p.scale * 0.8);
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y + Math.sin(time * 9 + b) * w * 0.22);
      ctx.quadraticCurveTo(p.x, p.y - w * 0.4, p.x + w, p.y + Math.cos(time * 9 + b) * w * 0.22);
      ctx.stroke();
    }
    if (dist < 1900) {
      const label = project(t.x, base + 590, t.z);
      if (label) {
        ctx.font = `700 ${Math.max(11, Math.min(19, 9000 / Math.max(300, dist)))}px Trebuchet MS, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(60,38,8,0.55)';
        ctx.fillText(`THERMAL +${t.lift.toFixed(0)}`, label.x + 1, label.y + 1);
        ctx.fillStyle = '#ffd98a';
        ctx.fillText(`THERMAL +${t.lift.toFixed(0)}`, label.x, label.y);
      }
    }
  }
}

function drawGate(ctx, gate, isNext, project, time) {
  const pulse = isNext ? 1 + Math.sin(time * 4) * 0.035 : 1;
  if (gate.kind === 'ring') {
    const pts = [];
    for (let k = 0; k <= 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      const p = project(gate.x + Math.cos(a) * gate.r * pulse,
        gate.y + Math.sin(a) * gate.r * pulse, gate.z);
      if (p) pts.push(p);
    }
    if (pts.length < 10) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.fillStyle = isNext ? 'rgba(255,211,77,0.13)' : 'rgba(160,200,230,0.07)';
    ctx.fill();
    ctx.strokeStyle = isNext ? '#ffd34d' : 'rgba(190,220,245,0.65)';
    ctx.lineWidth = isNext ? 7 : 4;
    ctx.stroke();
    ctx.strokeStyle = isNext ? '#fff3cf' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Checker ticks around the hoop so it reads as a gate, not a halo.
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + time * 0.25;
      const inner = project(gate.x + Math.cos(a) * gate.r * 0.9, gate.y + Math.sin(a) * gate.r * 0.9, gate.z);
      const outer = project(gate.x + Math.cos(a) * gate.r * 1.08, gate.y + Math.sin(a) * gate.r * 1.08, gate.z);
      if (inner && outer) {
        ctx.strokeStyle = k % 2 ? '#31465c' : '#fff8e6';
        ctx.lineWidth = isNext ? 5 : 3;
        ctx.beginPath(); ctx.moveTo(inner.x, inner.y); ctx.lineTo(outer.x, outer.y); ctx.stroke();
      }
    }
  } else {
    // Photo farm / hiker camp: a light pillar and a bobbing marker diamond.
    const ground = terrainHeight(gate.x, gate.z);
    const base = project(gate.x, ground, gate.z);
    const top = project(gate.x, gate.y + 90, gate.z);
    if (base && top) {
      const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
      grad.addColorStop(0, 'rgba(255,150,80,0.5)');
      grad.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(3, base.scale * 9);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    }
    const bob = Math.sin(time * 2.4) * 8;
    const m = project(gate.x, gate.y + bob, gate.z);
    if (m) {
      const s = Math.max(9, m.scale * 15);
      ctx.beginPath();
      ctx.moveTo(m.x, m.y - s); ctx.lineTo(m.x + s * 0.62, m.y);
      ctx.lineTo(m.x, m.y + s); ctx.lineTo(m.x - s * 0.62, m.y);
      ctx.closePath();
      ctx.fillStyle = isNext ? '#ff9a3d' : 'rgba(255,190,130,0.7)';
      ctx.fill();
      ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  if (isNext) {
    const label = project(gate.x, gate.y + gate.r + 34, gate.z);
    if (label) {
      ctx.font = '700 17px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(30,20,5,0.6)';
      ctx.fillText(gate.label.toUpperCase(), label.x + 1, label.y + 1);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(gate.label.toUpperCase(), label.x, label.y);
    }
  }
}

function drawClouds(ctx, clouds, plane, project, time) {
  const list = [];
  for (const c of clouds) {
    const x = c.x + ((time * 7) % 800);
    const p = project(x, c.y, c.z);
    if (p && p.depth < 5200) list.push({ c, p });
  }
  list.sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of list) {
    const w = c.s * p.scale;
    if (w < 8) continue;
    ctx.fillStyle = 'rgba(255,252,246,0.88)';
    for (let i = 0; i < c.puff; i++) {
      const ox = (i - (c.puff - 1) / 2) * w * 0.34;
      const oy = Math.sin(i * 2.1) * w * 0.05;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, w * 0.34, w * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(214,226,238,0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + w * 0.09, w * 0.52, w * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  void plane;
}

// The taxi from behind and above: high wing, striped fuselage, spinning
// prop disc, lit beacon. Banking rotates the whole airframe.
export function drawAircraft(ctx, W, H, plane, time, camMode) {
  if (camMode === 'cockpit') return;
  const cx = W / 2;
  const cy = H * 0.62 + plane.pitch * H * 0.1;
  const s = H / 800;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.82);
  ctx.scale(s, s);
  // Propeller disc ahead of the nose, blurred by speed.
  const propR = 74;
  ctx.beginPath();
  ctx.ellipse(0, -96, propR, propR * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(240,244,248,${0.1 + plane.throttle * 0.14})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,66,74,0.35)';
  ctx.lineWidth = 3; ctx.stroke();
  const bladeA = time * (14 + plane.throttle * 40);
  ctx.strokeStyle = 'rgba(46,50,58,0.75)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeA) * -propR, -96 + Math.sin(bladeA) * -propR * 0.34);
  ctx.lineTo(Math.cos(bladeA) * propR, -96 + Math.sin(bladeA) * propR * 0.34);
  ctx.stroke();
  // Main wing with rounded tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
  wingGrad.addColorStop(0, '#c84b32');
  wingGrad.addColorStop(0.5, '#e8e2d2');
  wingGrad.addColorStop(1, '#c84b32');
  ctx.beginPath();
  ctx.moveTo(-262, -34);
  ctx.quadraticCurveTo(-268, -58, -238, -60);
  ctx.lineTo(-44, -44);
  ctx.lineTo(44, -44);
  ctx.lineTo(238, -60);
  ctx.quadraticCurveTo(268, -58, 262, -34);
  ctx.lineTo(46, -6);
  ctx.lineTo(-46, -6);
  ctx.closePath();
  ctx.fillStyle = wingGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(70,40,30,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(70,40,30,0.4)'; ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 120, -50); ctx.lineTo(side * 122, -16);
    ctx.moveTo(side * 196, -56); ctx.lineTo(side * 198, -24);
    ctx.stroke();
    // Navigation lights: red left, green right, lit.
    ctx.beginPath();
    ctx.arc(side * 256, -44, 6, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff4444' : '#38e06a';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14;
    ctx.fill(); ctx.shadowBlur = 0;
  }
  // Fuselage tapering to the tail, cream with a red cheatline.
  const fuseGrad = ctx.createLinearGradient(-34, 0, 34, 0);
  fuseGrad.addColorStop(0, '#b9ac92');
  fuseGrad.addColorStop(0.42, '#f4ecd8');
  fuseGrad.addColorStop(1, '#a89a7e');
  ctx.beginPath();
  ctx.moveTo(-30, -108);
  ctx.quadraticCurveTo(-36, -30, -22, 66);
  ctx.quadraticCurveTo(-14, 108, 0, 112);
  ctx.quadraticCurveTo(14, 108, 22, 66);
  ctx.quadraticCurveTo(36, -30, 30, -108);
  ctx.quadraticCurveTo(0, -122, -30, -108);
  ctx.closePath();
  ctx.fillStyle = fuseGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(80,66,44,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-29, -70); ctx.quadraticCurveTo(0, -58, 29, -70);
  ctx.lineTo(24, 40); ctx.quadraticCurveTo(0, 50, -24, 40);
  ctx.closePath();
  ctx.fillStyle = '#c84b32'; ctx.fill();
  // Canopy glass with a sky reflection streak.
  ctx.beginPath();
  ctx.ellipse(0, -52, 21, 40, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-20, -90, 20, -14);
  glass.addColorStop(0, '#9fd4ee');
  glass.addColorStop(0.55, '#3d6d94');
  glass.addColorStop(1, '#274b68');
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(30,44,58,0.7)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-7, -68, 6, 20, 0.25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
  // Tailplane and fin with the taxi checker band.
  ctx.beginPath();
  ctx.moveTo(-96, 92); ctx.lineTo(-14, 78); ctx.lineTo(14, 78); ctx.lineTo(96, 92);
  ctx.lineTo(88, 108); ctx.lineTo(-88, 108);
  ctx.closePath();
  ctx.fillStyle = '#e8e2d2'; ctx.fill();
  ctx.strokeStyle = 'rgba(70,40,30,0.5)'; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6, 112); ctx.lineTo(-4, 40); ctx.quadraticCurveTo(0, 26, 8, 38);
  ctx.lineTo(10, 112);
  ctx.closePath();
  ctx.fillStyle = '#c84b32'; ctx.fill(); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#31465c' : '#fff8e6';
    ctx.fillRect(-4 + (i % 2) * 7, 52 + Math.floor(i / 2) * 9, 7, 9);
  }
  // Beacon strobe on the fin.
  if (Math.sin(time * 6) > 0.55) {
    ctx.beginPath(); ctx.arc(2, 34, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ff5544';
    ctx.shadowColor = '#ff5544'; ctx.shadowBlur = 18;
    ctx.fill(); ctx.shadowBlur = 0;
  }
  // Fixed gear legs and spats peeking under the wing.
  ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 26, 6); ctx.lineTo(side * 52, 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 54, 40, 9, 15, 0.2 * side, 0, Math.PI * 2);
    ctx.fillStyle = '#33302c'; ctx.fill();
  }
  ctx.restore();
}

// Soft shadow blob where the taxi's sun-shadow falls on the ground.
function drawShadow(ctx, plane, project) {
  const g = terrainHeight(plane.x, plane.z);
  const p = project(plane.x + (plane.y - g) * 0.35, g + 1, plane.z);
  if (!p) return;
  const fade = Math.max(0, 1 - (plane.y - g) / 420);
  if (fade <= 0.03) return;
  const w = Math.min(170, Math.max(6, p.scale * 15));
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(24,34,26,${0.3 * fade})`;
  ctx.fill();
}

export function drawScene(ctx, W, H, state) {
  const { plane, props, clouds, mission, gateIndex, time, camMode } = state;
  const cam = makeCamera(plane, camMode);
  const project = projector(cam, W, H);
  drawSky(ctx, W, H, cam, time);
  drawTerrain(ctx, W, H, plane, project);
  drawRunway(ctx, project);
  drawProps(ctx, props, plane, project);
  drawThermals(ctx, plane, project, time);
  if (mission) {
    mission.gates.forEach((gate, i) => {
      if (i >= gateIndex) drawGate(ctx, gate, i === gateIndex, project, time);
    });
  }
  drawClouds(ctx, clouds, plane, project, time);
  drawShadow(ctx, plane, project);
  drawAircraft(ctx, W, H, plane, time, camMode);
  // Speed streaks at the frame edges when fast or sinking in cold air.
  if (plane.speed > 105 && !plane.onGround) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + time * 2;
      const r1 = H * 0.52, r2 = r1 + (plane.speed - 100) * 0.9;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r1 * 1.25, H / 2 + Math.sin(a) * r1);
      ctx.lineTo(W / 2 + Math.cos(a) * r2 * 1.25, H / 2 + Math.sin(a) * r2);
      ctx.stroke();
    }
  }
  return project;
}
