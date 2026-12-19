// Chase-view renderer: sky, terrain, river, town, peaks, rings, runway, aircraft.
import { VIEW, COLORS } from './config.js';
import { terrainHeight, riverPoint } from './world.js';

export function makeProjector(plane) {
  const sinH = Math.sin(plane.heading), cosH = Math.cos(plane.heading);
  return function project(x, y, z) {
    const dx = x - plane.x, dz = z - plane.z, dy = y - plane.y;
    const fwd = dx * sinH + dz * cosH;
    const right = dx * cosH - dz * sinH;
    if (fwd < 8) return null;
    const s = VIEW.fov / fwd;
    return {
      x: VIEW.w / 2 + right * s + plane.roll * 60,
      y: VIEW.horizon - (dy + plane.pitch * fwd * 0.55) * s,
      s, fwd,
    };
  };
}

function poly(ctx, pts, fill) {
  if (pts.some(p => !p)) return;
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

export function drawSky(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, COLORS.skyTop); g.addColorStop(0.42, COLORS.skyMid);
  g.addColorStop(0.62, COLORS.skyLow); g.addColorStop(0.64, '#7a5a44'); g.addColorStop(1, '#2c4a3a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // low sun with glow, stars fading near the top
  const sg = ctx.createRadialGradient(1020, 250, 10, 1020, 250, 300);
  sg.addColorStop(0, 'rgba(255,217,138,.95)'); sg.addColorStop(0.18, 'rgba(255,180,90,.55)'); sg.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = sg; ctx.fillRect(620, 0, 660, 560);
  ctx.fillStyle = COLORS.sun; ctx.beginPath(); ctx.arc(1020, 250, 34, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 173) % VIEW.w, y = (i * 97) % 210;
    ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 18;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  // layered dusk fog bands hugging the horizon
  for (const [fy, fh, fa] of [[286, 46, .20], [318, 60, .30], [356, 74, .18]]) {
    const fg = ctx.createLinearGradient(0, fy, 0, fy + fh);
    fg.addColorStop(0, 'rgba(255,214,170,0)');
    fg.addColorStop(0.5, `rgba(255,214,170,${fa})`);
    fg.addColorStop(1, 'rgba(255,214,170,0)');
    ctx.fillStyle = fg; ctx.fillRect(0, fy, VIEW.w, fh);
  }
}

export function drawGround(ctx, plane, project) {
  // checker fields in world space, drawn far-to-near
  const step = 420, range = 7;
  const cx = Math.round(plane.x / step), cz = Math.round(plane.z / step);
  const cells = [];
  for (let i = -range; i <= range; i++) for (let j = -range; j <= range; j++) {
    cells.push([cx + i, cz + j]);
  }
  cells.sort((a, b) => {
    const da = (a[0] * step - plane.x) ** 2 + (a[1] * step - plane.z) ** 2;
    const db = (b[0] * step - plane.x) ** 2 + (b[1] * step - plane.z) ** 2;
    return db - da;
  });
  for (const [i, j] of cells) {
    const x0 = i * step, z0 = j * step;
    const pts = [[x0, z0], [x0 + step, z0], [x0 + step, z0 + step], [x0, z0 + step]]
      .map(([x, z]) => project(x, terrainHeight(x, z), z));
    if (pts.some(p => !p)) continue;
    const near = Math.min(1, 900 / Math.max(300, pts[0].fwd));
    ctx.globalAlpha = 0.55 + near * 0.45;
    poly(ctx, pts, (i + j) % 2 === 0 ? COLORS.fieldA : COLORS.fieldB);
  }
  ctx.globalAlpha = 1;
  // river ribbon
  ctx.strokeStyle = COLORS.river; ctx.lineCap = 'round';
  for (let t = 200; t < 5200; t += 260) {
    const a = riverPoint(t), b = riverPoint(t + 260);
    const pa = project(a.x, terrainHeight(a.x, a.z) + 3, a.z);
    const pb = project(b.x, terrainHeight(b.x, b.z) + 3, b.z);
    if (!pa || !pb) continue;
    ctx.lineWidth = Math.max(2, 90 * pa.s);
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  }
}

export function drawRunway(ctx, project, t) {
  const pts = [[-45, -520], [45, -520], [45, 520], [-45, 520]].map(([x, z]) => project(x, 2, z));
  poly(ctx, pts, '#3c414d');
  const edge = [[-45, -520], [-45, 520], [45, 520], [45, -520]];
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = project(edge[i][0], 3, edge[i][1]), b = project(edge[(i + 1) % 4][0], 3, edge[(i + 1) % 4][1]);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  // centreline dashes + threshold bars
  ctx.fillStyle = '#f5f2e8';
  for (let z = -470; z < 500; z += 110) {
    poly(ctx, [[-4, z], [4, z], [4, z + 55], [-4, z + 55]].map(([x, zz]) => project(x, 3, zz)), '#f5f2e8');
  }
  // blinking approach lanterns
  for (let i = 0; i < 8; i++) {
    const z = 560 + i * 90, on = Math.sin(t * 4 - i) > 0;
    const p = project(0, 8, z);
    if (p) { ctx.fillStyle = on ? '#ffe27a' : '#8a6a2a'; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, 7 * p.s), 0, 7); ctx.fill(); }
  }
}

export function drawWorldObjects(ctx, world, project) {
  const items = [];
  for (const pk of world.peaks) items.push({ d: pk, kind: 'peak' });
  for (const h of world.houses) items.push({ d: h, kind: 'house' });
  for (const tr of world.trees) items.push({ d: tr, kind: 'tree' });
  items.sort((a, b) => (b.d.x ** 2 + b.d.z ** 2) - (a.d.x ** 2 + a.d.z ** 2));
  for (const { d, kind } of items) {
    const gy = terrainHeight(d.x, d.z);
    if (kind === 'peak') {
      const l = project(d.x - d.w / 2, 0, d.z), r = project(d.x + d.w / 2, 0, d.z), top = project(d.x, d.h, d.z);
      if (!l || !r || !top) continue;
      poly(ctx, [l, r, top], COLORS.mountain);
      const sl = project(d.x - d.w * 0.16, d.h * 0.72, d.z), sr = project(d.x + d.w * 0.16, d.h * 0.72, d.z);
      poly(ctx, [sl, sr, top], COLORS.snow);
    } else if (kind === 'house') {
      const p = project(d.x, gy, d.z); if (!p || p.fwd > 4200) continue;
      const w = d.w * p.s, h = d.h * p.s;
      ctx.fillStyle = d.tone > 0.5 ? '#e8d9b8' : '#c98f5f';
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = '#8c3b2e';
      ctx.beginPath(); ctx.moveTo(p.x - w * 0.62, p.y - h); ctx.lineTo(p.x, p.y - h * 1.55); ctx.lineTo(p.x + w * 0.62, p.y - h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe9a3'; ctx.fillRect(p.x - w * 0.18, p.y - h * 0.62, Math.max(2, w * 0.14), Math.max(2, h * 0.2));
    } else {
      const p = project(d.x, gy, d.z); if (!p || p.fwd > 3600) continue;
      const s = d.s * p.s;
      ctx.fillStyle = '#5a3d24'; ctx.fillRect(p.x - s * 0.06, p.y - s * 0.4, s * 0.12, s * 0.4);
      ctx.fillStyle = '#1f5c3d';
      ctx.beginPath(); ctx.moveTo(p.x - s * 0.42, p.y - s * 0.3); ctx.lineTo(p.x, p.y - s * 1.5); ctx.lineTo(p.x + s * 0.42, p.y - s * 0.3); ctx.closePath(); ctx.fill();
    }
  }
  for (const c of world.clouds) {
    const p = project(c.x, c.y, c.z); if (!p) continue;
    ctx.fillStyle = 'rgba(255,244,230,.82)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.ellipse(p.x + i * c.s * p.s * 0.5, p.y + Math.abs(i) * 6 * p.s, c.s * p.s * 0.55, c.s * p.s * 0.2, 0, 0, 7); ctx.fill();
    }
  }
}

export function drawBirds(ctx, plane, project, t) {
  ctx.strokeStyle = 'rgba(30,36,60,.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const bx = Math.sin(t * 0.11 + i * 2.4) * 1500 + (i - 4) * 260;
    const bz = plane.z - 900 - i * 320, by = 520 + Math.sin(t + i) * 36;
    const p = project(bx, by, bz); if (!p) continue;
    const s = Math.max(4, 26 * p.s), flap = Math.sin(t * 9 + i * 1.7) * s * 0.45;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y + flap); ctx.quadraticCurveTo(p.x - s * 0.4, p.y - s * 0.3, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.4, p.y - s * 0.3, p.x + s, p.y + flap);
    ctx.stroke();
  }
}

export function drawRings(ctx, world, project, nextId, t) {
  for (const ring of world.rings) {
    const p = project(ring.x, ring.y, ring.z); if (!p) continue;
    const r = 95 * p.s;
    const isNext = ring.id === nextId;
    ctx.lineWidth = Math.max(2, 9 * p.s);
    ctx.strokeStyle = ring.done ? 'rgba(140,255,170,.75)' : isNext ? COLORS.ringNext : 'rgba(255,179,71,.8)';
    if (isNext) { ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 24 + Math.sin(t * 5) * 8; }
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
    ctx.shadowBlur = 0;
    // hanging lanterns around the ring
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + t * 0.25;
      ctx.fillStyle = ring.done ? '#9fe8b0' : '#ffcf6e';
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, Math.max(1.5, 6 * p.s), 0, 7); ctx.fill();
    }
    if (isNext) {
      ctx.fillStyle = '#fff3c4'; ctx.font = 'bold 22px Georgia'; ctx.textAlign = 'center';
      ctx.fillText('▼ NEXT', p.x, p.y - r - 14);
    }
  }
}

export function drawAircraft(ctx, plane, t) {
  const cx = VIEW.w / 2, cy = 520 + Math.sin(t * 2.2) * 4;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-plane.roll * 0.85);
  // wings
  const wing = ctx.createLinearGradient(-260, 0, 260, 0);
  wing.addColorStop(0, '#7a2e35'); wing.addColorStop(0.5, '#c94f4f'); wing.addColorStop(1, '#7a2e35');
  ctx.fillStyle = wing;
  ctx.beginPath(); ctx.moveTo(-268, 34); ctx.lineTo(-40, -6); ctx.lineTo(40, -6); ctx.lineTo(268, 34);
  ctx.lineTo(238, 58); ctx.lineTo(36, 26); ctx.lineTo(-36, 26); ctx.lineTo(-238, 58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a'; ctx.fillRect(-268, 30, 44, 8); ctx.fillRect(224, 30, 44, 8);
  // tail
  ctx.fillStyle = '#8c353d';
  ctx.beginPath(); ctx.moveTo(-86, 66); ctx.lineTo(0, 34); ctx.lineTo(86, 66); ctx.lineTo(66, 84); ctx.lineTo(-66, 84); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-8, 70); ctx.lineTo(0, 6); ctx.lineTo(14, 70); ctx.closePath(); ctx.fillStyle = '#a63d46'; ctx.fill();
  // fuselage
  const body = ctx.createLinearGradient(0, -70, 0, 90);
  body.addColorStop(0, '#f3e3c2'); body.addColorStop(0.55, '#d9a05b'); body.addColorStop(1, '#9c5a2e');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 8, 34, 86, 0, 0, 7); ctx.fill();
  // cockpit glass with lit instruments hint
  const glass = ctx.createLinearGradient(0, -58, 0, 6);
  glass.addColorStop(0, '#bfe6ff'); glass.addColorStop(1, '#2b5f8a');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -26, 22, 34, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,233,163,.95)';
  ctx.beginPath(); ctx.arc(-8, -12, 3.4, 0, 7); ctx.arc(8, -12, 3.4, 0, 7); ctx.arc(0, -2, 3, 0, 7); ctx.fill();
  // prop blur + spinner
  ctx.fillStyle = 'rgba(240,240,240,.20)';
  ctx.beginPath(); ctx.ellipse(0, -78, 88, 13, Math.sin(t * 40) * 0.12, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a2d20'; ctx.beginPath(); ctx.arc(0, -78, 10, 0, 7); ctx.fill();
  // lantern cargo glow under wings
  for (const sx of [-150, 150]) {
    const lg = ctx.createRadialGradient(sx, 52, 2, sx, 52, 42);
    lg.addColorStop(0, 'rgba(255,210,110,.95)'); lg.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(sx, 52, 42, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffcf6e'; ctx.beginPath(); ctx.ellipse(sx, 52, 9, 12, 0, 0, 7); ctx.fill();
  }
  ctx.restore();
}
