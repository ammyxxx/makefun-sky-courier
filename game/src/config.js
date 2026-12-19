// Sky Courier — Lantern Run: tuning constants in one place.
export const VIEW = { w: 1280, h: 720, fov: 620, horizon: 330 };
export const PLANE = {
  minSpeed: 42, maxSpeed: 168, cruise: 96,
  climbRate: 46, turnRate: 0.62, rollMax: 1.05,
  stallSpeed: 55, fuelMax: 100, hullMax: 100,
};
export const WORLD = { size: 9000, ringRadius: 95, runway: { x: 0, z: 0, len: 900, wid: 90, heading: 0 } };
export const COLORS = {
  skyTop: '#16265c', skyMid: '#3a5a9e', skyLow: '#f2a65a', sun: '#ffd98a',
  groundFar: '#2e5d4b', groundNear: '#57a06b', fieldA: '#6db56f', fieldB: '#c9a94e',
  river: '#3f7fbf', mountain: '#5b6b8c', snow: '#eef4ff', ring: '#ffb347', ringNext: '#ffe27a',
};
export const MISSIONS = [
  { name: 'Dawn Post', rings: 5, time: 150, wind: 0, blurb: 'Thread five lantern rings over the valley, then land on the home strip.' },
  { name: 'River Letters', rings: 7, time: 165, wind: 6, blurb: 'Follow the river bends. A crosswind pushes you off the line.' },
  { name: 'Summit Mail', rings: 8, time: 180, wind: 10, blurb: 'High rings by the snowy peaks, thin fuel, then a careful descent.' },
];
