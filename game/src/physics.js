// Flight model: throttle, pitch, banked turns, stall, wind, fuel and damage.
import { PLANE } from './config.js';
import { terrainHeight } from './world.js';

export function newPlane() {
  return {
    x: 0, y: 300, z: 700, heading: Math.PI, pitch: 0, roll: 0,
    speed: PLANE.cruise, throttle: 0.55, fuel: PLANE.fuelMax, hull: PLANE.hullMax,
    vy: 0, stalled: false, landed: false, crashed: false,
  };
}

export function stepPlane(p, input, dt, wind) {
  if (p.crashed || p.landed) return;
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.7, 0, 1);
  const targetSpeed = PLANE.minSpeed + p.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.55);
  p.speed -= Math.sin(p.pitch) * 26 * dt; // climbing bleeds speed, diving gains it
  p.speed = clamp(p.speed, 24, 190);

  const authority = clamp(p.speed / PLANE.cruise, 0.35, 1.25);
  p.pitch = clamp(p.pitch + input.pitch * dt * 0.85 * authority, -0.62, 0.62);
  if (!input.pitchHeld) p.pitch *= Math.pow(0.35, dt); // settle toward level
  const targetRoll = input.roll * PLANE.rollMax;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 4.2);
  p.heading += Math.sin(p.roll) * PLANE.turnRate * authority * dt;

  p.stalled = p.speed < PLANE.stallSpeed && p.pitch > 0.12;
  if (p.stalled) p.pitch -= dt * 0.9; // nose drops until speed returns

  const climb = Math.sin(p.pitch) * p.speed * 0.62 + (p.throttle - 0.45) * 16;
  p.vy += (climb - p.vy) * Math.min(1, dt * 2.4);
  if (p.stalled) p.vy -= 34 * dt;
  p.y += p.vy * dt;
  p.x += Math.sin(p.heading) * p.speed * dt + wind * dt;
  p.z += Math.cos(p.heading) * p.speed * dt;
  p.fuel = Math.max(0, p.fuel - dt * (0.32 + p.throttle * 0.85));
  if (p.fuel <= 0) { p.throttle = 0; }

  const ground = terrainHeight(p.x, p.z);
  const onStrip = Math.abs(p.x) < 70 && p.z > -520 && p.z < 520;
  if (p.y <= ground + 6) {
    const gentle = p.vy > -16 && Math.abs(p.roll) < 0.35 && p.speed < 118;
    if (onStrip && gentle && ground < 30) { p.landed = true; p.y = ground + 6; }
    else if (gentle && ground < 30 && p.speed < 92) { p.landed = true; p.y = ground + 6; p.hull -= 18; }
    else { p.crashed = true; p.hull = Math.max(0, p.hull - 70); p.y = ground + 6; }
  }
  if (p.y > 1900) { p.y = 1900; p.vy = Math.min(p.vy, 0); }
}

export function headingDeg(p) {
  let d = Math.round(((-p.heading) * 180 / Math.PI) % 360);
  return (d + 360) % 360;
}
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
