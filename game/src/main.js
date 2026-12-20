// Sky Courier 3D — game state, input, camera, main loop.
(function () {
  const stage = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.domElement.className = 'gl';
  stage.insertBefore(renderer.domElement, stage.firstChild);
  const camera = new THREE.PerspectiveCamera(62, 1280 / 720, 1, 26000);
  function resize() {
    const w = stage.clientWidth || 1280, h = stage.clientHeight || 720;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  const world = SC.buildScene();
  const scene = world.scene;
  const planeMesh = SC.buildPlane();
  scene.add(planeMesh);
  const hud = SC.makeHud();
  const params = new URLSearchParams(location.search);
  const demo = params.get('demo');
  const shot = params.get('shot');
  const SEASON_KEYS = ['spring', 'summer', 'autumn', 'winter'];
  let season = SEASON_KEYS.includes(params.get('season')) ? params.get('season') : 'summer';
  // day cycle: full loop 300s; start mid-afternoon so a mission flies
  // through golden hour into dusk. ?time=0..1 pins the start (shots).
  const DAY_CYCLE = 300;
  let dayT = params.get('time') !== null ? Number(params.get('time')) : 0.42;
  if (!(dayT >= 0 && dayT <= 1)) dayT = 0.42;
  world.setSeason(season);

  const state = {
    phase: 'title', mission: 0, plane: SC.newFlight(0), rings: [], ringGroup: null,
    ringsDone: 0, timeLeft: SC.MISSIONS[0].time, score: 0, message: '', messageUntil: 0,
    objective: '', targetDist: 0, endText: '', t: 0, paused: false,
    season: season, dayT: dayT,
  };
  function loadRings(mission) {
    if (state.ringGroup) scene.remove(state.ringGroup);
    const built = SC.buildRings(mission);
    state.ringGroup = built.group;
    state.rings = built.rings;
    scene.add(state.ringGroup);
  }
  loadRings(0);

  // ---- input: keyboard + mouse steering ----
  const keys = {}, pressed = [];
  let mouseX = 0, mouseY = 0, mouseActive = false;
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (!keys[k]) pressed.push(k);
    keys[k] = true;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    startAudio();
  });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    mouseActive = false;
    if (state.phase === 'flying' && !demo && !shot) state.paused = true;
  });
  stage.addEventListener('mousemove', e => {
    const r = stage.getBoundingClientRect();
    mouseX = ((e.clientX - r.left) / r.width - 0.5) * 2;
    mouseY = ((e.clientY - r.top) / r.height - 0.5) * 2;
    mouseActive = Math.abs(mouseX) > 0.14 || Math.abs(mouseY) > 0.14;
  });
  stage.addEventListener('mousedown', e => {
    const card = e.target && e.target.closest ? e.target.closest('[data-season]') : null;
    if (card && state.phase === 'title') {
      season = card.getAttribute('data-season');
      state.season = season;
      world.setSeason(season);
      hud.showTitle(state);
      startAudio();
      return;
    }
    pressed.push('click'); startAudio();
  });
  function readControls() {
    let pitch = 0, roll = 0, throttleDelta = 0;
    if (keys['arrowup'] || keys['w']) pitch += 1;
    if (keys['arrowdown'] || keys['s']) pitch -= 1;
    if (keys['arrowleft'] || keys['a']) roll -= 1;
    if (keys['arrowright'] || keys['d']) roll += 1;
    if (keys['shift']) throttleDelta += 1;
    if (keys['control']) throttleDelta -= 1;
    if (mouseActive && pitch === 0 && roll === 0) {
      roll = SC.clamp(mouseX * 1.5, -1, 1);
      pitch = SC.clamp(-mouseY * 1.4, -1, 1);
    }
    return { pitch, roll, throttleDelta, brake: !!keys[' '] };
  }

  // ---- tiny synth audio (engine hum + chimes), starts on first input ----
  let audioCtx = null, engineOsc = null, engineGain = null;
  function startAudio() {
    if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = audioCtx.createOscillator();
      engineGain = audioCtx.createGain();
      engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 72;
      engineGain.gain.value = 0;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(audioCtx.destination);
      engineOsc.start();
      startCicadas();
    } catch (e) { audioCtx = null; }
  }
  function tone(freq, dur, vol, type) {
    if (!audioCtx) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  }
  let cicadaGain = null;
  function startCicadas() {
    if (!audioCtx || cicadaGain) return;
    try {
      cicadaGain = audioCtx.createGain(); cicadaGain.gain.value = 0;
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 6;
      // amplitude-modulated buzz: carrier + fast tremolo, two detuned layers
      [4600, 5400].forEach(function (f, i) {
        const o = audioCtx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        const og = audioCtx.createGain(); og.gain.value = i ? 0.35 : 0.5;
        const lfo = audioCtx.createOscillator(); lfo.frequency.value = 13 + i * 4;
        const lfoG = audioCtx.createGain(); lfoG.gain.value = 0.5;
        lfo.connect(lfoG); lfoG.connect(og.gain);
        o.connect(og); og.connect(bp); o.start(); lfo.start();
      });
      bp.connect(cicadaGain); cicadaGain.connect(audioCtx.destination);
    } catch (e) { cicadaGain = null; }
  }
  const chime = () => { tone(880, 0.35, 0.16); setTimeout(() => tone(1318, 0.5, 0.14), 110); };
  const fanfare = () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.55, 0.16, 'triangle'), i * 150));
  const thud = () => tone(82, 0.4, 0.3, 'triangle');
  const crashSound = () => { tone(58, 0.9, 0.35, 'sawtooth'); tone(41, 1.1, 0.3, 'square'); };

  function reset(mission) {
    state.mission = mission;
    state.plane = SC.newFlight(mission);
    loadRings(mission);
    state.ringsDone = 0;
    state.timeLeft = SC.MISSIONS[mission].time;
    state.score = 0; state.message = ''; state.paused = false;
    state.objective = 'Thread ring 1 of ' + state.rings.length;
    state.phase = 'flying';
    hud.hideOverlay();
    snapCamera();
  }
  function say(text) { state.message = text; state.messageUntil = state.t + 2.6; }

  function autopilot() {
    const p = state.plane;
    const next = state.rings[state.ringsDone] || { x: 0, y: 70, z: 0 };
    const want = Math.atan2(next.x - p.x, next.z - p.z);
    const err = SC.wrapAngle(want - p.heading);
    return {
      pitch: SC.clamp((next.y - p.y) / 170, -1, 1),
      roll: SC.clamp(-err * 1.7, -1, 1),
      throttleDelta: p.speed < 108 ? 1 : p.speed > 132 ? -1 : 0,
      brake: false,
    };
  }

  function update(dt) {
    if (state.message && state.t > state.messageUntil) state.message = '';
    // ambient animation always runs (title screen is alive too)
    world.sky.material.uniforms.uTime.value = state.t;
    world.waterTex.offset.x = state.t * 0.008;
    world.waterTex.offset.y = state.t * 0.005;
    if (world.waterNorm) { world.waterNorm.offset.x = state.t * 0.014; world.waterNorm.offset.y = state.t * 0.009; }
    if (world.riverNorm) { world.riverNorm.offset.y = -state.t * 0.045; world.riverNorm.offset.x = state.t * 0.006; }
    world.clouds.children.forEach(c => {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 5600) c.position.x = -5600;
    });
    if (!state.paused) dayT = (dayT + dt / DAY_CYCLE) % 1;
    state.dayT = dayT; state.season = season;
    const dayInfo = world.applyDay(dayT);
    // settlement at night: exposure pinned to 1.0 (not a whole-scene lift)
    renderer.toneMappingExposure =
      (state.phase === 'won' || state.phase === 'lost') && dayInfo.night > 0.5
        ? 1.0 : dayInfo.exposure;
    if (world.fallingLeaves && season === 'autumn') {
      const lp = world.fallingLeaves.geometry.attributes.position;
      for (let i = 0; i < lp.count; i++) {
        let y = lp.getY(i) - dt * (14 + (i % 7) * 3);
        if (y < 40) y = 620;
        lp.setY(i, y);
        lp.setX(i, lp.getX(i) + Math.sin(state.t * 1.4 + i) * dt * 16);
      }
      lp.needsUpdate = true;
    }
    if (cicadaGain) {
      const want = (season === 'summer' && state.phase === 'flying' && !state.paused)
        ? 0.012 * (1 - dayInfo.night) : 0;
      cicadaGain.gain.value += (want - cicadaGain.gain.value) * Math.min(1, dt * 2);
    }
    state.rings.forEach((ring, i) => {
      const isNext = i === state.ringsDone && state.phase === 'flying';
      const pulse = isNext ? 1 + Math.sin(state.t * 3.4) * 0.035 : 1;
      ring.holder.scale.setScalar(pulse);
      ring.holder.rotation.z = Math.sin(state.t * 0.7 + i) * 0.02;
      // next ring emissive 2.2; spring screenshot review trims ring glow 8%
      const ringGlow = season === 'spring' ? 0.92 : 1;
      ring.torus.material.emissiveIntensity =
        (ring.done ? 0.55 : isNext ? 2.2 : 1.35) * ringGlow;
      ring.torus.material.color.set(ring.done ? 0x7fe8a0 : 0xffb347);
      ring.lanterns.forEach((lamp, k) => {
        lamp.material.emissiveIntensity = 2.1 * ringGlow;
        lamp.position.y = Math.sin(k / 10 * Math.PI * 2) * SC.WORLD.ringRadius +
          Math.sin(state.t * 2.6 + k * 1.3) * 3.2;
      });
    });
    if (state.phase !== 'flying' || state.paused) {
      if (engineGain) engineGain.gain.value = 0;
      return;
    }
    const p = state.plane;
    SC.stepFlight(p, demo || shot ? autopilot() : readControls(), dt, SC.MISSIONS[state.mission].wind);
    state.timeLeft -= dt;
    if (engineGain) {
      engineGain.gain.value = 0.028 + p.throttle * 0.05;
      engineOsc.frequency.value = 58 + p.throttle * 74;
    }
    const next = state.rings[state.ringsDone];
    if (next) {
      const d = Math.hypot(p.x - next.x, p.y - next.y, p.z - next.z);
      state.targetDist = d;
      if (d < 165) {
        next.done = true; state.ringsDone++;
        const bonus = 300 + Math.round(Math.max(0, 190 - d));
        state.score += bonus; chime();
        if (state.ringsDone >= state.rings.length) {
          state.objective = 'All rings lit — land on the home runway';
          say('All lanterns lit! Bring her home.');
        } else {
          state.objective = 'Thread ring ' + (state.ringsDone + 1) + ' of ' + state.rings.length;
          say('Ring ' + state.ringsDone + ' lit! +' + bonus);
        }
      }
    } else {
      state.targetDist = Math.hypot(p.x, p.z);
    }
    if (p.crashed) {
      state.phase = 'lost'; crashSound();
      if (engineGain) engineGain.gain.value = 0;
      state.endText = 'The mail is scattered over the valley. The lanterns will wait for another pilot.';
      hud.showEnd(state);
    } else if (p.landed) {
      thud();
      if (engineGain) engineGain.gain.value = 0;
      if (state.ringsDone >= state.rings.length) {
        state.phase = 'won';
        state.score += Math.round(state.timeLeft) * 10 + Math.round(p.fuel) * 5 + Math.round(p.hull) * 5;
        fanfare();
        state.endText = 'Every letter delivered before dark. The valley lights its lanterns for you.';
      } else {
        state.phase = 'lost';
        state.endText = 'Safe on the ground, but ' + (state.rings.length - state.ringsDone) + ' ring(s) stayed dark.';
      }
      hud.showEnd(state);
    } else if (state.timeLeft <= 0) {
      state.phase = 'lost';
      if (engineGain) engineGain.gain.value = 0;
      state.endText = 'Darkness fell over the valley and the post office closed its doors.';
      hud.showEnd(state);
    }
  }

  // ---- chase camera with lag + speed FOV ----
  const camPos = new THREE.Vector3(0, 260, 1500);
  function snapCamera() {
    const p = state.plane;
    // spring cover shot only: camera 5% farther, ~2 degrees higher
    const dist = shot === 'cover' ? 230 * 1.05 : 230;
    const lift = shot === 'cover' ? 82 + Math.tan(2 * Math.PI / 180) * dist : 82;
    camPos.set(p.x - Math.sin(p.heading) * dist, p.y + lift, p.z - Math.cos(p.heading) * dist);
  }
  function updateCamera(dt) {
    const p = state.plane;
    if (state.phase === 'title') {
      const a = state.t * 0.07;
      camera.position.set(Math.sin(a) * 980, 430 + Math.sin(state.t * 0.16) * 60, Math.cos(a) * 980);
      camera.lookAt(0, 170, -500);
      // parked plane on the runway for the title shot
      planeMesh.position.set(0, 52, 260);
      planeMesh.rotation.set(0, Math.PI, 0);
      planeMesh.userData.prop.rotation.z += dt * 2.2;
      return;
    }
    planeMesh.position.set(p.x, p.y, p.z);
    planeMesh.rotation.order = 'YXZ';
    planeMesh.rotation.y = p.heading;
    planeMesh.rotation.x = -p.pitch;
    planeMesh.rotation.z = p.roll * 0.92;
    planeMesh.userData.prop.rotation.z += dt * (6 + p.throttle * 46);
    const sway = Math.sin(state.t * 2.6) * 0.16;
    planeMesh.userData.lanternL.rotation.x = sway;
    planeMesh.userData.lanternR.rotation.x = -sway;
    const back = (238 + p.speed * 0.32) * (shot === 'cover' ? 1.05 : 1);
    const coverLift = shot === 'cover' ? Math.tan(2 * Math.PI / 180) * back : 0;
    const want = new THREE.Vector3(
      p.x - Math.sin(p.heading) * Math.cos(p.pitch) * back,
      p.y + 84 + coverLift - Math.sin(p.pitch) * back * 0.55,
      p.z - Math.cos(p.heading) * Math.cos(p.pitch) * back);
    camPos.lerp(want, Math.min(1, dt * 3.2));
    // camera must never dip into ground or a hillside: check its own spot
    // and the midpoint toward the plane, keep a clear safety margin
    const midX = (camPos.x + p.x) / 2, midZ = (camPos.z + p.z) / 2;
    const minY = Math.max(SC.terrainHeight(camPos.x, camPos.z),
      SC.terrainHeight(midX, midZ), 16) + 58;
    if (camPos.y < minY) camPos.y = minY;
    camera.position.copy(camPos);
    camera.lookAt(p.x + Math.sin(p.heading) * 260, p.y + 26 + Math.sin(p.pitch) * 120, p.z + Math.cos(p.heading) * 260);
    camera.fov = 62 + SC.clamp((p.speed - 96) * 0.07, -3, 7);
    camera.updateProjectionMatrix();
    // keep the shadow frustum centred on the action
    world.sun.position.set(p.x + world.sunOffset.x, world.sunOffset.y, p.z + world.sunOffset.z);
    world.sun.target.position.set(p.x, 0, p.z);
  }

  function handleKeys() {
    while (pressed.length) {
      const key = pressed.shift();
      if (state.phase === 'title') {
        if (['1', '2', '3'].includes(key)) {
          state.mission = Number(key) - 1;
          loadRings(state.mission);
          hud.showTitle(state);
        }
        if (['4', '5', '6', '7'].includes(key)) {
          season = SEASON_KEYS[Number(key) - 4];
          state.season = season;
          world.setSeason(season);
          hud.showTitle(state);
        }
        if (key === 'enter' || key === 'click') reset(state.mission);
      } else if (state.phase === 'won' || state.phase === 'lost') {
        if (key === 'enter' || key === 'click' || key === 'r') reset(state.mission);
        if (key === 'm') { state.phase = 'title'; state.plane = SC.newFlight(state.mission); loadRings(state.mission); hud.showTitle(state); }
      } else {
        if (key === 'p') state.paused = !state.paused;
        if (key === 'r') reset(state.mission);
        if (key === 'm') { state.phase = 'title'; state.plane = SC.newFlight(state.mission); loadRings(state.mission); hud.showTitle(state); }
      }
    }
  }

  // ---- screenshot / demo presets (real rendered frames) ----
  function preset(name) {
    if (name === 'title') { state.phase = 'title'; state.t = 6; hud.showTitle(state); return; }
    if (name === 'summit') {
      reset(2);
      Object.assign(state.plane, { x: 1250, y: 1010, z: -2650, heading: Math.atan2(2050 - 1250, -1900 + 2650), speed: 118, throttle: 0.8 });
      state.ringsDone = 4; state.score = 1500;
      state.rings.forEach((r, i) => { r.done = i < 4; });
      state.objective = 'Thread ring 5 of 8';
    } else if (name === 'end') {
      reset(0);
      Object.assign(state.plane, { x: -260, y: 330, z: -420, heading: Math.atan2(260, 420), speed: 104 });
      state.ringsDone = state.rings.length; state.score = 3950;
      state.rings.forEach(r => { r.done = true; });
      state.phase = 'won';
      state.objective = 'All rings lit — land on the home runway';
      state.endText = 'Every letter delivered before dark. The valley lights its lanterns for you.';
      hud.showEnd(state);
    } else { // cover: approaching the first ring over the river at dusk
      reset(0);
      Object.assign(state.plane, { x: -180, y: 350, z: -760, heading: Math.atan2(-420 + 180, -1500 + 760), speed: 112, throttle: 0.72 });
      state.objective = 'Thread ring 1 of 5';
    }
    snapCamera();
    // settle the chase camera instantly for a composed frame
    for (let i = 0; i < 90; i++) updateCamera(1 / 30);
  }
  window.SC_DEBUG = { state, renderer, scene, camera, reset };
  if (shot) preset(shot);
  else if (demo) reset(SC.clamp(Number(demo) - 1 || 0, 0, 2));
  else hud.showTitle(state);
  resize();

  let last = performance.now();
  function frame(nowMs) {
    const dt = Math.max(0, Math.min(0.05, (nowMs - last) / 1000));
    last = nowMs;
    state.t += dt;
    handleKeys();
    update(dt);
    updateCamera(dt);
    document.getElementById('hud').style.display = state.phase === 'title' ? 'none' : ''; if (state.phase !== 'title') hud.draw(state);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__skyCourier = { state, reset, renderer, scene, camera };
})();
