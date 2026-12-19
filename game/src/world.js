// The valley: deterministic terrain, river, town, peaks and the ring course.
import { WORLD } from './config.js';

function hash(x, z) { let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); }

export function terrainHeight(x, z) {
  const d = Math.hypot(x, z);
  const hills = Math.sin(x * 0.0011) * Math.cos(z * 0.0013) * 90
    + Math.sin((x + z) * 0.00045) * 130;
  const rim = Math.max(0, (d - 2600) / 2200) ** 2 * 620;
  const flat = Math.min(1, Math.max(0, (d - 700) / 900)); // keep the home strip flat
  return Math.max(0, (hills + rim) * flat);
}

export function buildWorld(missionIndex) {
  const peaks = [], trees = [], houses = [], clouds = [];
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 7) * Math.PI * 2, r = 3200 + hash(i, 8) * 2400;
    peaks.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, h: 520 + hash(i, 9) * 560, w: 700 + hash(i, 10) * 700 });
  }
  for (let i = 0; i < 420; i++) {
    const x = (hash(i, 21) - 0.5) * WORLD.size, z = (hash(i, 22) - 0.5) * WORLD.size;
    if (Math.hypot(x, z) < 650) continue;
    trees.push({ x, z, s: 14 + hash(i, 23) * 22 });
  }
  for (let i = 0; i < 70; i++) {
    const x = 500 + (hash(i, 31) - 0.5) * 1100, z = -900 + (hash(i, 32) - 0.5) * 900;
    houses.push({ x, z, w: 34 + hash(i, 33) * 30, h: 22 + hash(i, 34) * 26, tone: hash(i, 35) });
  }
  for (let i = 0; i < 42; i++) {
    clouds.push({ x: (hash(i, 41) - 0.5) * WORLD.size, y: 620 + hash(i, 42) * 420, z: (hash(i, 43) - 0.5) * WORLD.size, s: 90 + hash(i, 44) * 170 });
  }
  // Ring course: a readable circuit out over the river and back to the strip.
  const courses = [
    [[0, 320, -1400], [700, 380, -2300], [1500, 340, -1900], [1600, 420, -800], [700, 360, -350]],
    [[-500, 300, -1300], [-1300, 360, -2100], [-900, 430, -3000], [200, 380, -3300], [1200, 440, -2600], [1500, 350, -1400], [600, 320, -500]],
    [[0, 520, -1600], [1100, 700, -2500], [2100, 860, -1900], [2300, 760, -600], [1400, 900, 500], [200, 820, 900], [-900, 640, 300], [-500, 420, -500]],
  ];
  const rings = courses[missionIndex].map(([x, y, z], i) => ({ x, y, z, id: i, done: false }));
  return { peaks, trees, houses, clouds, rings, runway: WORLD.runway };
}

export function riverPoint(t) { // a lazy S-curve the course roughly follows
  return { x: Math.sin(t * 0.0009) * 900 - 200, z: -t };
}
