// Sky Courier 3D — tuning constants.
window.SC = window.SC || {};
SC.MISSIONS = [
  { name: 'Dawn Post', rings: 5, time: 150, wind: 0, fuel: 100,
    blurb: 'Thread five lantern rings over the island valley, then land on the home strip.' },
  { name: 'River Letters', rings: 7, time: 165, wind: 6, fuel: 88,
    blurb: 'Follow the river bends in a crosswind. Seven rings, tighter fuel.' },
  { name: 'Summit Mail', rings: 8, time: 180, wind: 10, fuel: 72,
    blurb: 'High rings by the snowy peaks, thin fuel, then a careful descent.' },
];
SC.PLANE = { minSpeed: 42, maxSpeed: 168, cruise: 96, stallSpeed: 55, turnRate: 0.62 };
SC.WORLD = { size: 9000, ringRadius: 95, runwayLen: 1040, runwayWid: 90 };
SC.hash = function (x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
SC.rng = function (seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};
SC.clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
SC.lerp = function (a, b, t) { return a + (b - a) * t; };
SC.wrapAngle = function (a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
// Smooth value noise + fbm, shared by terrain shape and colour breakup.
SC.noise2 = function (x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = SC.hash(xi, zi), b = SC.hash(xi + 1, zi);
  const c = SC.hash(xi, zi + 1), d = SC.hash(xi + 1, zi + 1);
  return SC.lerp(SC.lerp(a, b, u), SC.lerp(c, d, u), v);
};
SC.fbm = function (x, z, oct) {
  let sum = 0, amp = 0.55, norm = 0;
  for (let i = 0; i < (oct || 4); i++) {
    sum += SC.noise2(x, z) * amp; norm += amp;
    x = x * 2.03 + 11.7; z = z * 2.03 - 7.3; amp *= 0.5;
  }
  return sum / norm;
};
// Island valley height field, shared by terrain mesh, physics and placement.
// Rolling fbm lowland + ridged-noise mountain spines: no smooth Gaussian
// domes, no abrupt bumps; every rise has spurs, gullies and a long foothill.
SC.terrainHeight = function (x, z) {
  const d = Math.hypot(x, z);
  const island = Math.max(0, 1 - Math.pow(d / 4400, 2.4));
  let h = island * 120
    + (SC.fbm(x * 0.00042 + 3.1, z * 0.00042 - 1.4, 4) - 0.5) * 210 * island
    + (SC.fbm(x * 0.0016 - 6.2, z * 0.0016 + 4.8, 3) - 0.5) * 52 * island;
  // mountain spines: broad mask, height carved by ridged noise so the
  // silhouette is a chain of uneven peaks and saddles, not one round dome
  function spine(cx, cz, sx, sz, amp, seed) {
    const mask = Math.exp(-Math.pow((x - cx) / sx, 2)) * Math.exp(-Math.pow((z - cz) / sz, 2));
    if (mask < 0.003) return 0;
    const r = 1 - Math.abs(2 * SC.fbm(x * 0.00085 + seed, z * 0.00085 - seed, 4) - 1);
    const detail = SC.fbm(x * 0.0032 + seed * 2, z * 0.0032, 3);
    return mask * amp * (0.34 + 0.66 * Math.pow(r, 1.7)) * (0.82 + detail * 0.36);
  }
  h += spine(2350, -1450, 1250, 2400, 640, 8.4);   // east / north-east range
  h += spine(-2650, 950, 1050, 1900, 460, 21.7);   // west range
  h += spine(-900, -3300, 1700, 950, 330, 35.2);   // far north hills
  // river carve: a sine channel running south -> north
  const riverX = Math.sin(z * 0.00075) * 780 - 420;
  const rd = Math.abs(x - riverX);
  if (rd < 280) h = SC.lerp(Math.min(h, 14), h, Math.pow(rd / 280, 1.7));
  // home valley settles gently, runway plateau is exactly flat with a
  // smooth apron so terrain can never poke through the strip
  const home = Math.exp(-(x * x + z * z) / (2 * 700 * 700));
  h = SC.lerp(h, 26, home * 0.9);
  const dx = Math.max(Math.abs(x) - 200, 0), dz = Math.max(Math.abs(z) - 780, 0);
  const pd = Math.hypot(dx, dz);
  if (pd < 300) { const t = pd / 300; h = SC.lerp(24, h, t * t * (3 - 2 * t)); }
  // seabed beyond the island
  if (d > 4400) h = Math.min(h, 4 - (d - 4400) * 0.01);
  return h;
};
// Slope magnitude (rise over run) at a point, for placement screening.
SC.terrainSlope = function (x, z) {
  const e = 26;
  return Math.hypot(SC.terrainHeight(x + e, z) - SC.terrainHeight(x - e, z),
    SC.terrainHeight(x, z + e) - SC.terrainHeight(x, z - e)) / (2 * e);
};
SC.riverX = function (z) { return Math.sin(z * 0.00075) * 780 - 420; };
