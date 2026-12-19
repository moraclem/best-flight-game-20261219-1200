// The valley the taxi flies: one seeded heightfield with a river, patchwork
// fields, a home runway and the rising-air columns that give the game its name.

export const RUNWAY = { x: 0, z: 0, heading: 0, length: 520, width: 46 };
export const WORLD_R = 5200; // soft edge: turn-back warning past this radius

// Small deterministic hash so every load grows the same valley.
export function hash2(a, b) {
  let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function smooth(t) { return t * t * (3 - 2 * t); }

// Value noise on a coarse lattice, bilinearly smoothed.
function noise(x, z, cell) {
  const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
  const fx = smooth(x / cell - gx), fz = smooth(z / cell - gz);
  const a = hash2(gx, gz), b = hash2(gx + 1, gz);
  const c = hash2(gx, gz + 1), d = hash2(gx + 1, gz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

// The river bends down the valley floor; distance to its centre line drives
// both the carve in the terrain and the cold sinking air above the water.
export function riverCentreX(z) {
  return 620 * Math.sin(z * 0.00042) + 260 * Math.sin(z * 0.00113 + 1.7);
}

export function terrainHeight(x, z) {
  const dist = Math.hypot(x, z);
  // Rolling hills that grow into a rim of peaks around the valley.
  let h = noise(x, z, 900) * 150 + noise(x + 5000, z - 3000, 340) * 55;
  const rim = Math.max(0, (dist - 2600) / 2200);
  h += rim * rim * 620 + noise(x - 9000, z + 4000, 700) * rim * 260;
  // Carve the river channel.
  const rd = Math.abs(x - riverCentreX(z));
  const carve = Math.max(0, 1 - rd / 300);
  h = h * (1 - carve * 0.82) - carve * carve * 26;
  // Flatten a shelf for the home airfield and its apron.
  const ax = Math.abs(x - RUNWAY.x), az = Math.abs(z - RUNWAY.z);
  const shelf = Math.max(0, 1 - Math.max(ax / 430, az / 820));
  h = h * (1 - smooth(Math.min(1, shelf * 1.6))) + 6 * smooth(Math.min(1, shelf * 1.6));
  return h;
}

export function isWater(x, z) {
  return Math.abs(x - riverCentreX(z)) < 100 && terrainHeight(x, z) < 5;
}

// Colour one terrain facet by height, slope and land use. Fields are a
// checker of crops keyed to a coarse grid so the valley reads farmed.
export function facetColour(x, z, h, slope) {
  if (Math.abs(x - riverCentreX(z)) < 105 && h < 7) {
    return [46, 116, 158]; // river water
  }
  if (slope > 0.85) return h > 430 ? [232, 238, 244] : [118, 110, 102]; // rock / snow
  if (h > 520) return [226, 233, 240];
  if (h > 330) return [96, 116, 92]; // high pasture
  const field = hash2(Math.floor(x / 420), Math.floor(z / 420));
  const nearRiver = Math.abs(x - riverCentreX(z)) < 520;
  if (nearRiver && field < 0.72) {
    const crops = [[196, 168, 74], [122, 164, 76], [168, 132, 66], [92, 148, 84]];
    return crops[Math.floor(field * 13) % crops.length];
  }
  if (field < 0.34) return [58, 104, 62];   // pine woods
  if (field < 0.62) return [86, 138, 72];   // meadow
  return [116, 156, 80];                    // grass
}

// Thermals: warm columns over sunlit ground. Riding one climbs for free and
// sips fuel; the river's cold air does the opposite. This is the core choice.
export const THERMALS = [
  { x: 520, z: 1150, r: 210, lift: 9.5 },
  { x: -780, z: 2050, r: 240, lift: 11 },
  { x: 1250, z: 2900, r: 260, lift: 12.5 },
  { x: -420, z: 3550, r: 220, lift: 10 },
  { x: 980, z: -1250, r: 230, lift: 10.5 },
  { x: -1350, z: -650, r: 250, lift: 11.5 },
  { x: 1750, z: 650, r: 240, lift: 12 },
  { x: -1900, z: 1500, r: 270, lift: 13 },
];

// Vertical air movement at a point: positive lifts, negative sinks.
export function airLift(x, y, z) {
  let lift = 0;
  for (const t of THERMALS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.r) {
      const core = 1 - d / t.r;
      const ceiling = Math.max(0, 1 - Math.max(0, y - 620) / 420);
      lift += t.lift * core * core * ceiling;
    }
  }
  const rd = Math.abs(x - riverCentreX(z));
  if (rd < 260 && y < 320) lift -= 5.5 * (1 - rd / 260); // cold air over water
  return lift;
}

// Seeded props: pines, farmhouses and a lighthouse-style beacon tower near
// the strip, placed once so the valley is identical on every load.
export function buildProps() {
  const props = [];
  for (let i = 0; i < 900; i++) {
    const a = hash2(i, 7) * Math.PI * 2;
    const r = 380 + hash2(i, 13) * 3600;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 260 && Math.abs(z) < 560) continue; // keep the strip clear
    if (isWater(x, z)) continue;
    const h = terrainHeight(x, z);
    if (h > 430) continue;
    const roll = hash2(i, 29);
    if (roll < 0.86) props.push({ kind: 'pine', x, z, h, s: 0.8 + hash2(i, 31) * 0.9 });
    else if (roll < 0.97) props.push({ kind: 'house', x, z, h, s: 0.9 + hash2(i, 37) * 0.7, rot: hash2(i, 41) * Math.PI });
  }
  props.push({ kind: 'tower', x: 150, z: -210, h: terrainHeight(150, -210), s: 1, rot: 0 });
  props.push({ kind: 'hangar', x: -170, z: 130, h: terrainHeight(-170, 130), s: 1, rot: 0.2 });
  props.push({ kind: 'hangar', x: -190, z: -60, h: terrainHeight(-190, -60), s: 0.85, rot: -0.1 });
  return props;
}

// Clouds drift slowly on the valley wind; positions are seeded, motion is not.
export function buildClouds() {
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (hash2(i, 53) - 0.5) * 7600,
      z: (hash2(i, 59) - 0.5) * 7600,
      y: 560 + hash2(i, 61) * 340,
      s: 130 + hash2(i, 67) * 240,
      puff: 3 + Math.floor(hash2(i, 71) * 3),
    });
  }
  return clouds;
}
