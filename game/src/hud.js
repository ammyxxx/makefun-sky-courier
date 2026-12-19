// Cockpit HUD: lit instrument panel, tapes, compass, mission banner, screens.
import { VIEW, MISSIONS } from './config.js';
import { headingDeg } from './physics.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,20,38,.78)';
  ctx.strokeStyle = 'rgba(255,217,138,.65)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
}
function label(ctx, text, x, y, size = 15, color = '#ffd98a', align = 'left') {
  ctx.fillStyle = color; ctx.font = `bold ${size}px Georgia`; ctx.textAlign = align;
  ctx.fillText(text, x, y);
}
function gauge(ctx, x, y, r, frac, color, text, sub) {
  ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.max(0, Math.min(1, frac)))); ctx.stroke();
  label(ctx, text, x, y + 6, 24, '#ffffff', 'center');
  label(ctx, sub, x, y + 28, 13, '#ffd98a', 'center');
}

export function drawHud(ctx, state) {
  const { plane, mission, ringsDone, timeLeft, score } = state;
  const alt = Math.max(0, Math.round(plane.y));
  const spd = Math.round(plane.speed * 1.94); // knots-flavoured
  const hdg = headingDeg(plane);
  // top mission bar
  panel(ctx, 24, 20, 560, 74);
  label(ctx, `✉ ${MISSIONS[mission].name}  ·  Rings ${ringsDone}/${state.world.rings.length}`, 44, 52, 24, '#ffffff');
  label(ctx, state.objective, 44, 80, 16, '#cfe0ff');
  panel(ctx, 980, 20, 276, 74);
  label(ctx, `TIME ${Math.max(0, Math.ceil(timeLeft))}s`, 1118, 52, 26, timeLeft < 25 ? '#ff8a7a' : '#ffffff', 'center');
  label(ctx, `SCORE ${score}`, 1118, 80, 17, '#ffd98a', 'center');
  // compass strip
  panel(ctx, 470, 20, 340, 46);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let i = -4; i <= 4; i++) {
    const d = ((Math.round(hdg / 45) + i) % 8 + 8) % 8;
    label(ctx, dirs[d], 640 + i * 40, 50, i === 0 ? 22 : 15, i === 0 ? '#ffe27a' : '#9fb6dd', 'center');
  }
  label(ctx, '▼', 640, 34, 14, '#ffe27a', 'center');
  // bottom instrument panel
  panel(ctx, 24, 560, 430, 140);
  gauge(ctx, 105, 628, 46, spd / 330, '#7ad0ff', String(spd), 'SPEED kt');
  gauge(ctx, 230, 628, 46, alt / 1500, '#9fe8b0', String(alt), 'ALTITUDE m');
  gauge(ctx, 355, 628, 46, hdg / 360, '#ffd98a', String(hdg).padStart(3, '0') + '°', 'HEADING');
  panel(ctx, 826, 560, 430, 140);
  label(ctx, 'THROTTLE', 850, 592, 15); bar(ctx, 850, 602, 250, 16, plane.throttle, '#ffb347');
  label(ctx, `${Math.round(plane.throttle * 100)}%`, 1120, 616, 18, '#ffffff');
  label(ctx, 'FUEL', 850, 646, 15); bar(ctx, 850, 656, 250, 16, plane.fuel / 100, plane.fuel < 25 ? '#ff8a7a' : '#7ad0ff');
  label(ctx, `${Math.round(plane.fuel)}`, 1120, 670, 18, '#ffffff');
  label(ctx, 'HULL', 850, 694, 15); bar(ctx, 930, 682, 170, 14, plane.hull / 100, plane.hull < 40 ? '#ff8a7a' : '#9fe8b0');
  drawMinimap(ctx, state);
  if (plane.stalled) {
    ctx.fillStyle = 'rgba(180,30,20,.85)'; ctx.beginPath(); ctx.roundRect(520, 120, 240, 48, 10); ctx.fill();
    label(ctx, '⚠ STALL — nose down!', 640, 151, 21, '#ffffff', 'center');
  }
  if (state.message) label(ctx, state.message, 640, 205, 30, '#ffe27a', 'center');
  // target arrow: centre compass when ahead, pinned to the screen edge when off-view
  if (state.targetBearing !== null) {
    const b = state.targetBearing, offView = Math.abs(b) > 0.62;
    const ax = offView ? (b > 0 ? 1218 : 62) : 640, ay = offView ? 360 : 250;
    if (offView) { ctx.fillStyle = 'rgba(16,20,38,.72)'; ctx.beginPath(); ctx.arc(ax, ay, 40, 0, 7); ctx.fill(); }
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(b);
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(13, 12); ctx.lineTo(-13, 12); ctx.closePath(); ctx.fill();
    ctx.restore();
    label(ctx, `${Math.round(state.targetDist)} m`, ax, ay + 58, 16, '#ffffff', 'center');
    if (offView) label(ctx, 'NEXT', ax, ay - 50, 14, '#ffe27a', 'center');
  }
}
// Valley minimap: runway, rings (next one pulsing) and the aircraft arrow.
function drawMinimap(ctx, state) {
  const x0 = 1102, y0 = 116, w = 154, h = 154, scale = w / 7600;
  panel(ctx, x0, y0, w, h);
  const px = wx => x0 + w / 2 + wx * scale, py = wz => y0 + h / 2 + wz * scale;
  ctx.fillStyle = '#ffd98a'; ctx.fillRect(px(0) - 2, py(-520), 4, 1040 * scale);
  label(ctx, 'HOME', px(0), py(620), 11, '#ffd98a', 'center');
  state.world.rings.forEach((r, i) => {
    ctx.fillStyle = r.done ? '#9fe8b0' : i === state.ringsDone ? '#ffe27a' : '#ffb347';
    ctx.beginPath(); ctx.arc(px(r.x), py(r.z), i === state.ringsDone ? 6 : 4, 0, 7); ctx.fill();
  });
  const p = state.plane;
  ctx.save(); ctx.translate(px(p.x), py(p.z)); ctx.rotate(Math.atan2(Math.sin(p.heading), -Math.cos(p.heading)));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w * Math.max(0, Math.min(1, frac)), h, 7); ctx.fill();
}

export function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(8,12,30,.45)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  label(ctx, 'SKY COURIER', 640, 150, 76, '#ffe9b8', 'center');
  label(ctx, '— Lantern Run —', 640, 198, 34, '#ffb347', 'center');
  label(ctx, 'Fly the mail through glowing lantern rings over the valley, then bring her home to the strip.', 640, 244, 20, '#e8efff', 'center');
  MISSIONS.forEach((m, i) => {
    const x = 190 + i * 310, sel = state.mission === i;
    panel(ctx, x, 290, 280, 150);
    if (sel) { ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(x, 290, 280, 150, 14); ctx.stroke(); }
    label(ctx, `${i + 1}. ${m.name}`, x + 140, 332, 24, '#ffffff', 'center');
    label(ctx, `${m.rings} rings · ${m.time}s${m.wind ? ' · wind' : ''}`, x + 140, 362, 16, '#ffd98a', 'center');
    wrap(ctx, m.blurb, x + 140, 392, 240, 15, '#cfe0ff');
  });
  label(ctx, 'Press 1 / 2 / 3 to choose a mission · ENTER or CLICK to take off', 640, 510, 23, '#ffffff', 'center');
  label(ctx, 'Mouse steers · W/S throttle · ↑↓ pitch · ←→ / A D bank · SHIFT boost · SPACE brake · P pause · R restart', 640, 552, 18, '#cfe0ff', 'center');
  label(ctx, 'Land gently on the lit runway after the last ring. Watch fuel, hull and the stall.', 640, 586, 18, '#cfe0ff', 'center');
}
function wrap(ctx, text, x, y, maxW, size, color) {
  ctx.font = `${size}px Georgia`; ctx.fillStyle = color; ctx.textAlign = 'center';
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW) { ctx.fillText(line, x, yy); yy += size + 5; line = ''; }
    line += w + ' ';
  }
  ctx.fillText(line, x, yy);
}

export function drawEnd(ctx, state) {
  ctx.fillStyle = 'rgba(8,12,30,.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const win = state.phase === 'won';
  label(ctx, win ? '✉ DELIVERED!' : state.plane.crashed ? '💥 DOWN IN THE VALLEY' : '⏰ OUT OF TIME', 640, 220, 58, win ? '#9fe8b0' : '#ff9a8a', 'center');
  label(ctx, state.endText, 640, 272, 22, '#e8efff', 'center');
  panel(ctx, 440, 310, 400, 170);
  label(ctx, `Score            ${state.score}`, 640, 356, 24, '#ffffff', 'center');
  label(ctx, `Rings            ${state.ringsDone}/${state.world.rings.length}`, 640, 396, 24, '#ffffff', 'center');
  label(ctx, `Hull / Fuel      ${Math.round(state.plane.hull)} / ${Math.round(state.plane.fuel)}`, 640, 436, 24, '#ffffff', 'center');
  label(ctx, 'ENTER / CLICK — fly again      M — mission menu', 640, 545, 22, '#ffe27a', 'center');
}
export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,12,30,.5)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  label(ctx, '⏸ PAUSED', 640, 340, 52, '#ffffff', 'center');
  label(ctx, 'P to resume · R to restart', 640, 390, 21, '#cfe0ff', 'center');
}
