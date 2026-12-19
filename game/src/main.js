// Sky Courier — Lantern Run: game state, mission flow, scoring, main loop.
import { VIEW, MISSIONS } from './config.js';
import { buildWorld } from './world.js';
import { newPlane, stepPlane } from './physics.js';
import { makeProjector, drawSky, drawGround, drawRunway, drawWorldObjects, drawRings, drawAircraft, drawBirds } from './render.js';
import { drawHud, drawTitle, drawEnd, drawPaused } from './hud.js';
import { makeInput } from './input.js';
import { startAudio, engineSound, chime, thud, crashSound, fanfare } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = makeInput(canvas);

const state = {
  phase: 'title', mission: 0, world: buildWorld(0), plane: newPlane(),
  ringsDone: 0, timeLeft: MISSIONS[0].time, score: 0, message: '', messageUntil: 0,
  objective: '', targetBearing: null, targetDist: 0, endText: '', t: 0, paused: false,
  demo: new URLSearchParams(location.search).get('demo'),
};

function reset(mission) {
  state.mission = mission;
  state.world = buildWorld(mission);
  state.plane = newPlane();
  state.plane.fuel = [100, 88, 72][mission]; // each route flies a different margin
  state.ringsDone = 0;
  state.timeLeft = MISSIONS[mission].time;
  state.score = 0; state.message = ''; state.paused = false;
  state.objective = `Thread ring 1 of ${state.world.rings.length}`;
  state.phase = 'flying';
}
function say(text, now) { state.message = text; state.messageUntil = now + 2.4; }

function update(dt) {
  const now = state.t;
  if (state.message && now > state.messageUntil) state.message = '';
  if (state.phase !== 'flying' || state.paused) return;
  const p = state.plane;
  let controls = input.read();
  if (state.demo) controls = autopilot(dt); // screenshot / attract mode
  stepPlane(p, controls, dt, MISSIONS[state.mission].wind);
  engineSound(p.throttle, true);
  state.timeLeft -= dt;

  const next = state.world.rings[state.ringsDone];
  if (next) {
    const d = Math.hypot(p.x - next.x, p.y - next.y, p.z - next.z);
    state.targetDist = d;
    const want = Math.atan2(next.x - p.x, next.z - p.z);
    state.targetBearing = wrapAngle(want - p.heading);
    if (d < 155) { // generous lantern-ring capture, no pixel-perfect threading
      next.done = true; state.ringsDone++;
      const bonus = 300 + Math.round(Math.max(0, 180 - d));
      state.score += bonus; chime();
      if (state.ringsDone >= state.world.rings.length) {
        state.objective = 'All rings lit — land on the home runway';
        say('✉ All lanterns lit! Bring her home.', now);
      } else {
        state.objective = `Thread ring ${state.ringsDone + 1} of ${state.world.rings.length}`;
        say(`🏮 Ring ${state.ringsDone} lit! +${bonus}`, now);
      }
    }
  } else {
    state.targetDist = Math.hypot(p.x, p.z);
    state.targetBearing = wrapAngle(Math.atan2(-p.x, -p.z) - p.heading);
  }

  if (p.crashed) {
    state.phase = 'lost'; crashSound(); engineSound(0, false);
    state.endText = 'The mail is scattered over the valley. The lanterns will wait for another pilot.';
  } else if (p.landed) {
    const allRings = state.ringsDone >= state.world.rings.length;
    thud(); engineSound(0, false);
    if (allRings) {
      state.phase = 'won';
      state.score += Math.round(state.timeLeft) * 10 + Math.round(p.fuel) * 5 + Math.round(p.hull) * 5;
      fanfare();
      state.endText = 'Every letter delivered before dark. The valley lights its lanterns for you.';
    } else {
      state.phase = 'lost';
      state.endText = `Safe on the ground, but ${state.world.rings.length - state.ringsDone} ring(s) stayed dark.`;
    }
  } else if (state.timeLeft <= 0) {
    state.phase = 'lost'; engineSound(0, false);
    state.endText = 'Darkness fell over the valley and the post office closed its doors.';
  }
}

// Simple autopilot used only with ?demo=1 (attract mode / screenshots).
function autopilot(dt) {
  const p = state.plane;
  const next = state.world.rings[state.ringsDone] || { x: 0, y: 60, z: 0 };
  const want = Math.atan2(next.x - p.x, next.z - p.z);
  const err = wrapAngle(want - p.heading);
  const climb = Math.max(-1, Math.min(1, (next.y - p.y) / 160));
  return {
    pitch: climb, pitchHeld: true,
    roll: Math.max(-1, Math.min(1, err * 1.6)),
    throttleDelta: p.speed < 105 ? 1 : p.speed > 130 ? -1 : 0,
  };
}
function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

function draw() {
  const project = makeProjector(state.plane);
  drawSky(ctx, state.t);
  drawGround(ctx, state.plane, project);
  drawRunway(ctx, project, state.t);
  drawWorldObjects(ctx, state.world, project);
  drawRings(ctx, state.world, project, state.ringsDone, state.t);
  drawBirds(ctx, state.plane, project, state.t);
  drawAircraft(ctx, state.plane, state.t);
  if (state.phase === 'title') drawTitle(ctx, state);
  else {
    drawHud(ctx, state);
    if (state.phase === 'won' || state.phase === 'lost') drawEnd(ctx, state);
    if (state.paused) drawPaused(ctx);
  }
}

function handleKeys() {
  for (const key of input.takePressed()) {
    startAudio();
    if (state.phase === 'title') {
      if (['1', '2', '3'].includes(key)) { state.mission = Number(key) - 1; state.world = buildWorld(state.mission); }
      if (key === 'enter' || key === 'click') reset(state.mission);
    } else if (state.phase === 'won' || state.phase === 'lost') {
      if (key === 'enter' || key === 'click' || key === 'r') reset(state.mission);
      if (key === 'm') { state.phase = 'title'; state.plane = newPlane(); state.world = buildWorld(state.mission); }
    } else {
      if (key === 'p') state.paused = !state.paused;
      if (key === 'r') reset(state.mission);
      if (key === 'm') { state.phase = 'title'; state.plane = newPlane(); }
    }
  }
}

if (state.demo) { reset(Number(state.demo) - 1 || 0); }
let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  state.t += dt;
  handleKeys();
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// Exposed for automated play-testing / screenshot scripts.
window.__skyCourier = { state, reset };
