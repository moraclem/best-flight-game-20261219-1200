// Three sorties, three different reasons to leave the strip. Each is a list
// of gates to reach in order, then a landing back home to close the fare.

export const MISSIONS = [
  {
    id: 'rings',
    name: 'Sortie 1 · Ring Run',
    brief: 'Thread 6 fare rings down the valley, then land home.',
    fuel: 100, timeLimit: 240,
    gates: [
      { kind: 'ring', x: 60, y: 190, z: 900, r: 62, label: 'Ring 1' },
      { kind: 'ring', x: 520, y: 260, z: 1500, r: 58, label: 'Ring 2 · thermal' },
      { kind: 'ring', x: -240, y: 210, z: 2150, r: 56, label: 'Ring 3' },
      { kind: 'ring', x: -780, y: 330, z: 2750, r: 56, label: 'Ring 4 · thermal' },
      { kind: 'ring', x: 180, y: 240, z: 3300, r: 54, label: 'Ring 5' },
      { kind: 'ring', x: 420, y: 180, z: 2500, r: 54, label: 'Ring 6 · homeward' },
    ],
    landing: 'Land on the home strip to collect the fare.',
  },
  {
    id: 'courier',
    name: 'Sortie 2 · Thermal Courier',
    brief: 'Photo-pass 3 beacon farms low and slow. Fuel is short — climb free in thermals.',
    fuel: 48, timeLimit: 300,
    gates: [
      { kind: 'photo', x: 900, y: 150, z: 1250, r: 150, label: 'Photo: east farm' },
      { kind: 'photo', x: -1150, y: 170, z: 2300, r: 150, label: 'Photo: west farm' },
      { kind: 'photo', x: 1450, y: 190, z: 3100, r: 150, label: 'Photo: far farm' },
    ],
    landing: 'Bring the film home: land on the strip.',
  },
  {
    id: 'rescue',
    name: 'Sortie 3 · Ridge Rescue',
    brief: 'Find the stranded hiker camp, circle it low, then grease a precision landing.',
    fuel: 78, timeLimit: 300,
    gates: [
      { kind: 'camp', x: -1650, y: 300, z: 1750, r: 170, label: 'Hiker camp' },
      { kind: 'ring', x: -700, y: 260, z: 900, r: 60, label: 'Return ring' },
    ],
    landing: 'Precision landing: touch down inside the painted box.',
    precision: true,
  },
];

export function missionByIndex(i) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, i))];
}

// Score a finished sortie: time left, fuel left and an unbent airframe all
// pay; a hard arrival pays less even when it counts.
export function scoreSortie(mission, state) {
  const timeBonus = Math.max(0, Math.round(mission.timeLimit - state.elapsed)) * 4;
  const fuelBonus = Math.round(state.fuel) * 6;
  const hullBonus = Math.round(state.hull) * 5;
  const gateBonus = state.gatesDone * 250;
  const softBonus = state.touchdownSink > -2.2 ? 300 : 0;
  return {
    total: gateBonus + timeBonus + fuelBonus + hullBonus + softBonus,
    gateBonus, timeBonus, fuelBonus, hullBonus, softBonus,
  };
}
