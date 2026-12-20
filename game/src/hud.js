// DOM HUD: objective, compass, gauges, minimap, title / end overlays.
SC.makeHud = function () {
  const el = id => document.getElementById(id);
  const objective = el('objective'), compass = el('compass'), stats = el('stats'),
    gauges = el('gauges'), msg = el('msg'), overlay = el('overlay'),
    map = el('map').getContext('2d');
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

  function bar(label, value, max, unit) {
    const pct = SC.clamp(value / max * 100, 0, 100);
    return label + ' <b>' + Math.round(value) + unit + '</b>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>';
  }
  function draw(state) {
    const p = state.plane;
    const headingDeg = ((Math.atan2(Math.sin(p.heading), Math.cos(p.heading)) * 180 / Math.PI) + 360) % 360;
    const dir = dirs[Math.round(headingDeg / 45) % 8];
    objective.innerHTML = '<b>' + SC.MISSIONS[state.mission].name + '</b><br>' + state.objective +
      (state.targetDist ? '<br>Target ' + Math.round(state.targetDist) + ' m' : '');
    compass.textContent = dir + '  ' + String(Math.round(headingDeg)).padStart(3, '0') + '°';
    const mins = Math.max(0, Math.floor(state.timeLeft / 60));
    const secs = Math.max(0, Math.floor(state.timeLeft % 60));
    const dayNames = [[0.08, 'Dawn'], [0.3, 'Morning'], [0.47, 'Afternoon'], [0.57, 'Golden hour'],
      [0.67, 'Dusk'], [1.01, 'Night']];
    const dayName = (dayNames.find(d => (state.dayT || 0) < d[0]) || dayNames[5])[1];
    const seasonName = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' }[state.season] || '';
    stats.innerHTML = seasonName + ' · ' + dayName + '<br>Score <b>' + state.score + '</b><br>' +
      'Rings ' + state.ringsDone + ' / ' + state.rings.length + '<br>' +
      'Time ' + mins + ':' + String(secs).padStart(2, '0') +
      (state.paused ? '<br><b>PAUSED</b>' : '') +
      (p.stall ? '<br><b style="color:#ff9a8a">STALL — nose down + throttle</b>' : '');
    gauges.innerHTML =
      bar('Speed', p.speed * 1.94, 330, ' kt') +
      bar('Altitude', Math.max(0, p.y - 24), 1600, ' m') +
      bar('Throttle', p.throttle * 100, 100, '%') +
      bar('Fuel', p.fuel, 100, '') +
      bar('Hull', p.hull, 100, '');
    msg.textContent = state.message || '';
    drawMap(state);
  }
  // Pre-rendered terrain base for the minimap: hillshaded heights, sea,
  // sand, forest, rock and snow, with a real coastline traced from the
  // height field. Built once (340x340, drawn scaled into the 170px map).
  let mapBase = null;
  function buildMapBase() {
    const B = 256, c = document.createElement('canvas');
    c.width = c.height = B;
    const g = c.getContext('2d');
    const img = g.createImageData(B, B);
    const heights = new Float32Array(B * B);
    const span = 9400;
    for (let py = 0; py < B; py++) for (let px = 0; px < B; px++) {
      const wx = (px / B - 0.5) * span, wz = (py / B - 0.5) * span;
      heights[py * B + px] = SC.terrainHeight(wx, wz);
    }
    function col(h, shade) {
      let r, gg, b;
      if (h < 17) { const t = SC.clamp((17 - h) / 60, 0, 1); r = 52 - t * 22; gg = 118 - t * 34; b = 168 - t * 30; }
      else if (h < 30) { r = 232; gg = 211; b = 150; }
      else if (h < 130) { const t = (h - 30) / 100; r = 128 - t * 34; gg = 178 - t * 26; b = 96 - t * 16; }
      else if (h < 300) { const t = (h - 130) / 170; r = 94 - t * 26; gg = 152 - t * 30; b = 80 - t * 6; }
      else if (h < 470) { const t = (h - 300) / 170; r = 68 + t * 62; gg = 122 + t * 30; b = 74 + t * 52; }
      else { const t = SC.clamp((h - 470) / 170, 0, 1); r = 176 + t * 76; gg = 184 + t * 68; b = 196 + t * 58; }
      return [r * shade, gg * shade, b * shade];
    }
    for (let py = 0; py < B; py++) for (let px = 0; px < B; px++) {
      const i = py * B + px, h = heights[i];
      const hx = heights[py * B + Math.min(B - 1, px + 1)] - heights[py * B + Math.max(0, px - 1)];
      const hz = heights[Math.min(B - 1, py + 1) * B + px] - heights[Math.max(0, py - 1) * B + px];
      // NW light hillshade; sea stays flat
      const shade = h < 17 ? 1 : SC.clamp(1 + (-hx * 0.9 - hz * 0.55) / 130, 0.62, 1.32);
      let rgb = col(h, shade);
      // coastline: land pixel touching sea gets a pale shore line
      const coast = h >= 17 && (heights[py * B + Math.max(0, px - 1)] < 17 ||
        heights[py * B + Math.min(B - 1, px + 1)] < 17 ||
        heights[Math.max(0, py - 1) * B + px] < 17 ||
        heights[Math.min(B - 1, py + 1) * B + px] < 17);
      if (coast) rgb = [246, 231, 184];
      img.data[i * 4] = rgb[0]; img.data[i * 4 + 1] = rgb[1];
      img.data[i * 4 + 2] = rgb[2]; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function drawMap(state) {
    const S = 170, mid = S / 2, scale = S / 9400;
    const X = wx => mid + wx * scale, Y = wz => mid + wz * scale;
    if (!mapBase) mapBase = buildMapBase();
    map.clearRect(0, 0, S, S);
    map.save();
    map.beginPath(); map.arc(mid, mid, mid - 2, 0, 7); map.clip();
    map.imageSmoothingEnabled = true;
    map.drawImage(mapBase, 0, 0, S, S);
    // river
    map.strokeStyle = 'rgba(140,215,250,.95)'; map.lineWidth = 2.6;
    map.lineCap = 'round';
    map.beginPath();
    for (let z = -4400; z <= 4400; z += 200) {
      const x = X(SC.riverX(z)), y = Y(z);
      z === -4400 ? map.moveTo(x, y) : map.lineTo(x, y);
    }
    map.stroke();
    map.strokeStyle = 'rgba(255,255,255,.5)'; map.lineWidth = 0.9; map.stroke();
    // village houses (real positions recorded by the world builder)
    if (SC.townSpots) {
      map.fillStyle = 'rgba(255,214,150,.95)';
      for (const hs of SC.townSpots) map.fillRect(X(hs.x) - 1.1, Y(hs.z) - 1.1, 2.2, 2.2);
    }
    // runway: dark strip, white centreline dashes, threshold bars
    const rw = SC.WORLD.runwayWid * scale, rl = SC.WORLD.runwayLen * scale;
    map.fillStyle = '#3c414d';
    map.fillRect(mid - rw / 2 - 0.8, mid - rl / 2, rw + 1.6, rl);
    map.strokeStyle = '#ffffff'; map.lineWidth = 1.1;
    map.setLineDash([3, 2.6]);
    map.beginPath(); map.moveTo(mid, mid - rl / 2 + 2); map.lineTo(mid, mid + rl / 2 - 2); map.stroke();
    map.setLineDash([]);
    map.fillStyle = '#ffffff';
    map.fillRect(mid - rw / 2, mid - rl / 2, rw, 1.8);
    map.fillRect(mid - rw / 2, mid + rl / 2 - 1.8, rw, 1.8);
    // ring route (dashed, through every ring in order)
    map.strokeStyle = 'rgba(255,190,90,.55)'; map.lineWidth = 1.2;
    map.setLineDash([3.5, 3]);
    map.beginPath();
    state.rings.forEach(function (r, i) {
      i === 0 ? map.moveTo(X(r.x), Y(r.z)) : map.lineTo(X(r.x), Y(r.z));
    });
    map.stroke(); map.setLineDash([]);
    // target line: plane -> next ring (or runway when all lit)
    const p = state.plane;
    const next = state.rings[state.ringsDone];
    const tx = next ? X(next.x) : mid, ty = next ? Y(next.z) : mid;
    map.strokeStyle = 'rgba(255,233,140,.9)'; map.lineWidth = 1.5;
    map.setLineDash([4.5, 3]);
    map.beginPath(); map.moveTo(X(p.x), Y(p.z)); map.lineTo(tx, ty); map.stroke();
    map.setLineDash([]);
    // rings: done = green, next = pulsing gold, upcoming = orange, numbered
    state.rings.forEach(function (r, i) {
      const cx = X(r.x), cy = Y(r.z);
      if (i === state.ringsDone && !r.done) {
        const pulse = 6.5 + Math.sin(state.t * 5) * 1.9;
        map.strokeStyle = 'rgba(255,226,122,.95)'; map.lineWidth = 1.8;
        map.beginPath(); map.arc(cx, cy, pulse, 0, 7); map.stroke();
      }
      map.fillStyle = r.done ? '#57d977' : i === state.ringsDone ? '#ffe27a' : '#ff9a3e';
      map.strokeStyle = 'rgba(40,26,10,.85)'; map.lineWidth = 1;
      map.beginPath(); map.arc(cx, cy, i === state.ringsDone ? 4.4 : 3.7, 0, 7);
      map.fill(); map.stroke();
      map.fillStyle = '#2c1c08';
      map.font = 'bold 6.5px Georgia'; map.textAlign = 'center'; map.textBaseline = 'middle';
      map.fillText(r.done ? '✓' : String(i + 1), cx, cy + 0.4);
    });
    // plane arrow with heading, white with dark outline + nose tick
    map.save();
    map.translate(X(p.x), Y(p.z));
    map.rotate(Math.atan2(Math.sin(p.heading), -Math.cos(p.heading)) + Math.PI);
    map.fillStyle = '#ffffff'; map.strokeStyle = 'rgba(20,20,40,.9)'; map.lineWidth = 1.2;
    map.beginPath();
    map.moveTo(0, -9.5); map.lineTo(3.2, -1); map.lineTo(8, 4.5); map.lineTo(3, 4.5);
    map.lineTo(3, 8); map.lineTo(-3, 8); map.lineTo(-3, 4.5); map.lineTo(-8, 4.5);
    map.lineTo(-3.2, -1); map.closePath();
    map.fill(); map.stroke();
    map.restore();
    map.restore(); // un-clip
    // rim + north marker
    map.strokeStyle = 'rgba(255,220,170,.55)'; map.lineWidth = 1.4;
    map.beginPath(); map.arc(mid, mid, mid - 2, 0, 7); map.stroke();
    map.fillStyle = '#ffe9a3';
    map.beginPath();
    map.moveTo(mid, 3); map.lineTo(mid + 4.6, 13); map.lineTo(mid, 10.6); map.lineTo(mid - 4.6, 13);
    map.closePath(); map.fill();
    map.font = 'bold 10px Georgia'; map.textAlign = 'center'; map.textBaseline = 'middle';
    map.fillStyle = '#fff3cf';
    map.fillText('N', mid + 11, 9);
  }
  function showTitle(state) {
    overlay.classList.remove('hidden');
    overlay.classList.remove('end');
    overlay.classList.add('title');
    const cards = SC.MISSIONS.map(function (m, i) {
      return '<div class="card' + (i === state.mission ? ' sel' : '') + '"><h3>' + (i + 1) + ' · ' + m.name +
        '</h3><p>' + m.blurb + '</p><p>' + m.rings + ' rings · ' + m.time + 's · fuel ' + m.fuel + '</p></div>';
    }).join('');
    const seasonCards = [['spring', '🌸 Spring'], ['summer', '☀ Summer'], ['autumn', '🍂 Autumn'], ['winter', '❄ Winter']]
      .map(function (sc, i) {
        return '<div class="card season' + (sc[0] === state.season ? ' sel' : '') + '" data-season="' + sc[0] +
          '"><h3>' + sc[1] + '</h3><p>key ' + (4 + i) + '</p></div>';
      }).join('');
    overlay.innerHTML = '<h1>Sky Courier</h1><h2>LANTERN RUN · 3D</h2>' +
      '<p class="intro">Thread every glowing lantern ring in order, then land gently on the home runway to win. ' +
      'Crash into the ground, run out of time, or land before the rings are lit and the mail run fails. ' +
      'Follow the gold marker on the minimap to the next ring.</p>' +
      '<div class="cards mission">' + cards + '</div>' +
      '<div class="cards season-row">' + seasonCards + '</div>' +
      '<p class="controls"><b>Enter / Click</b> to fly · <b>1 2 3</b> mission · <b>4 5 6 7</b> or click season<br>' +
      'Arrows / WASD steer · mouse steers too · Shift/Ctrl throttle · Space brake · P pause · R restart</p>';
  }
  function showEnd(state) {
    overlay.classList.remove('hidden');
    overlay.classList.remove('title');
    overlay.classList.add('end');
    overlay.innerHTML = '<h1>' + (state.phase === 'won' ? 'Delivered!' : 'Flight Over') + '</h1>' +
      '<h2>SCORE ' + state.score + '</h2><p>' + state.endText + '</p>' +
      '<p><b>Enter / R</b> fly again · <b>M</b> back to missions</p>';
  }
  function hideOverlay() { overlay.classList.add('hidden'); overlay.classList.remove('title', 'end'); overlay.innerHTML = ''; }
  return { draw, showTitle, showEnd, hideOverlay };
};
