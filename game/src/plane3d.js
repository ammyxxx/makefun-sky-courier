// The courier aircraft: low-poly model + flight physics.
SC.buildPlane = function () {
  const plane = new THREE.Group();
  const skinTex = SC.makeSkinTexture(), wingTex = SC.makeWingTexture();
  const red = new THREE.MeshStandardMaterial({ color: 0xe0705e, flatShading: true, roughness: 0.42, metalness: 0.18, map: wingTex });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf6e7c6, flatShading: true, roughness: 0.5, map: wingTex });
  const tan = new THREE.MeshStandardMaterial({ color: 0xe8b878, flatShading: true, roughness: 0.45, metalness: 0.14, map: skinTex, bumpMap: skinTex, bumpScale: 0.35 });

  // fuselage: tapered cylinder + rounded nose/tail
  const body = new THREE.Mesh(new THREE.CylinderGeometry(9, 4.5, 74, 10), tan);
  body.rotation.x = Math.PI / 2; body.castShadow = true;
  plane.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(9.4, 12, 10), red);
  nose.position.z = 37; nose.scale.z = 1.15; nose.castShadow = true;
  plane.add(nose);
  const tailCone = new THREE.Mesh(new THREE.SphereGeometry(4.8, 10, 8), tan);
  tailCone.position.z = -37;
  plane.add(tailCone);
  // cheatline stripe
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(9.25, 6.4, 46, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x8c3b2e, flatShading: true, side: THREE.DoubleSide }));
  stripe.rotation.x = Math.PI / 2; stripe.position.set(0, -2.4, 4);
  plane.add(stripe);

  // cockpit glass
  const glass = new THREE.Mesh(new THREE.SphereGeometry(8.6, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0x9fd4f2, roughness: 0.08, metalness: 0.65, emissive: 0x2a4a6e, emissiveIntensity: 0.35, transparent: true, opacity: 0.88 }));
  glass.position.set(0, 6.5, 14); glass.scale.set(0.92, 0.78, 1.7);
  plane.add(glass);

  // main wing with cream tips + aileron hints
  const wing = new THREE.Mesh(new THREE.BoxGeometry(118, 3.2, 21), red);
  wing.position.set(0, -1, 9); wing.castShadow = true;
  plane.add(wing);
  for (const sx of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(17, 3.5, 20), cream);
    tip.position.set(sx * 57, -0.8, 9); tip.rotation.z = sx * 0.045;
    plane.add(tip);
    const aileron = new THREE.Mesh(new THREE.BoxGeometry(30, 1.6, 7),
      new THREE.MeshStandardMaterial({ color: 0x8c3038, flatShading: true }));
    aileron.position.set(sx * 40, -1.6, -3.5);
    plane.add(aileron);
    // struts
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 30, 5),
      new THREE.MeshStandardMaterial({ color: 0x6e4a2c }));
    strut.position.set(sx * 17, -8, 10); strut.rotation.z = sx * 0.85;
    plane.add(strut);
    // landing gear leg + wheel
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 15, 6),
      new THREE.MeshStandardMaterial({ color: 0x444a55, metalness: 0.5, roughness: 0.4 }));
    leg.position.set(sx * 13, -13, 13); leg.rotation.z = sx * 0.3;
    plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(5.4, 2.5, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0x22242c, roughness: 0.9 }));
    wheel.position.set(sx * 16, -20, 13); wheel.rotation.y = Math.PI / 2;
    wheel.castShadow = true;
    plane.add(wheel);
    // wingtip light
    const light = new THREE.Mesh(new THREE.SphereGeometry(2.7, 10, 8),
      new THREE.MeshBasicMaterial({ color: sx < 0 ? 0xff6b5e : 0x7dff9a }));
    light.position.set(sx * 66, 0.4, 9);
    plane.add(light);
    // hanging cargo lantern under each wing
    const lantern = new THREE.Group();
    const lampBody = new THREE.Mesh(new THREE.SphereGeometry(5.6, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffa83e, emissiveIntensity: 2.2, map: SC.makeLanternTexture(), emissiveMap: SC.makeLanternTexture() }));
    lampBody.scale.y = 1.2;
    lantern.add(lampBody);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4, 2.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x8c3b2e }));
    cap.position.y = 7;
    lantern.add(cap);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 11, 4),
      new THREE.MeshStandardMaterial({ color: 0x5a3d24 }));
    rope.position.y = 13;
    lantern.add(rope);
    lantern.position.set(sx * 34, -17, 9);
    plane.add(lantern);
    plane.userData[sx < 0 ? 'lanternL' : 'lanternR'] = lantern;
  }
  // tailplane + fin
  const tail = new THREE.Mesh(new THREE.BoxGeometry(42, 2.4, 14), red);
  tail.position.set(0, 2, -36); tail.castShadow = true;
  plane.add(tail);
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(15, 2); finShape.lineTo(12, 19);
  finShape.quadraticCurveTo(4, 22, 0, 14); finShape.closePath();
  const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(finShape, { depth: 2.2, bevelEnabled: false }), red);
  fin.position.set(-1.1, 2, -44); fin.rotation.y = Math.PI / 2;
  plane.add(fin);
  const finStripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.5, 13), cream);
  finStripe.position.set(0, 13, -38);
  plane.add(finStripe);

  // propeller: spinner + blurred disc + blades
  const prop = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(21, 28),
    new THREE.MeshBasicMaterial({ color: 0xf5f2e8, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }));
  prop.add(disc);
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(4.2, 40, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x5a3823, flatShading: true }));
    blade.rotation.z = i * Math.PI / 2 + 0.5;
    prop.add(blade);
  }
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(5.2, 13, 12),
    new THREE.MeshStandardMaterial({ color: 0x8c3b2e, flatShading: true, roughness: 0.4 }));
  spinner.rotation.x = Math.PI / 2; spinner.position.z = 5;
  prop.add(spinner);
  prop.position.z = 47;
  plane.add(prop);
  plane.userData.prop = prop;

  // warm point light so the aircraft glows against the dusk
  const glow = new THREE.PointLight(0xffc98a, 1.1, 340);
  glow.position.set(0, 6, 10);
  plane.add(glow);
  plane.scale.setScalar(1.55);
  return plane;
};

SC.newFlight = function (mission) {
  return {
    x: 0, y: 150, z: 1150, heading: Math.PI, pitch: 0.02, roll: 0,
    speed: 96, throttle: 0.62, fuel: SC.MISSIONS[mission].fuel, hull: 100,
    crashed: false, landed: false, stall: false,
  };
};
// controls: {pitch -1..1, roll -1..1, throttleDelta -1..1, brake}
SC.stepFlight = function (p, controls, dt, wind) {
  // sub-step so a fast frame can never tunnel through a ridge or the ground
  const steps = Math.max(1, Math.min(24, Math.ceil(Math.abs(p.speed) * dt / 7)));
  for (let i = 0; i < steps; i++) {
    SC._stepFlightOnce(p, controls, dt / steps, wind);
    if (p.crashed || p.landed) break;
  }
};
SC._stepFlightOnce = function (p, controls, dt, wind) {
  if (p.fuel <= 0) p.throttle = Math.max(0, p.throttle - dt * 0.5); // dead engine: no throttle-up
  else p.throttle = SC.clamp(p.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  const targetSpeed = 34 + p.throttle * 140 - Math.max(0, p.pitch) * 26;
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.55);
  if (controls.brake) p.speed = Math.max(30, p.speed - dt * 46);
  p.stall = p.speed < SC.PLANE.stallSpeed;
  const authority = SC.clamp(p.speed / 95, 0.35, 1.15);
  p.roll += ((controls.roll * 0.95) - p.roll) * Math.min(1, dt * 3.4);
  p.heading += -p.roll * SC.PLANE.turnRate * authority * dt * 1.35;
  const pitchTarget = controls.pitch * 0.42 - (p.stall ? 0.34 : 0);
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.2);
  const vx = Math.sin(p.heading) * Math.cos(p.pitch) * p.speed + wind;
  const vz = Math.cos(p.heading) * Math.cos(p.pitch) * p.speed;
  const vy = Math.sin(p.pitch) * p.speed - (p.stall ? 26 : 0) + (p.speed - 88) * 0.045;
  p.x += vx * dt; p.z += vz * dt; p.y += vy * dt;
  const rr = Math.hypot(p.x, p.z);
  if (rr > 5050) { p.x *= 5050 / rr; p.z *= 5050 / rr; }
  p.y = Math.min(p.y, 2400);
  p.fuel = SC.clamp(p.fuel - dt * (0.32 + p.throttle * 0.75), 0, 100);

  const ground = Math.max(SC.terrainHeight(p.x, p.z), 16);
  const onRunway = Math.abs(p.x) < 52 && Math.abs(p.z) < SC.WORLD.runwayLen / 2 + 30;
  const floorY = onRunway ? 30 : ground + 14;
  if (p.y <= floorY) {
    const gentle = vy > -17 && Math.abs(p.roll) < 0.34 && p.speed < 128;
    if (onRunway && gentle && Math.abs(SC.wrapAngle(p.heading)) < 0.5 || onRunway && gentle && Math.abs(SC.wrapAngle(p.heading - Math.PI)) < 0.5) {
      p.landed = true; p.y = floorY;
    } else if (gentle && ground > 30 && p.speed < 72) {
      p.landed = true; p.y = floorY; // rough field landing, still counts as down
    } else {
      p.crashed = true; p.y = floorY;
    }
  }
};

// Aircraft skin: panel lines, rivets, cheatline and courier lettering.
SC.makeSkinTexture = function () {
  return SC.canvasTex(512, 9909, function (g, S, r) {
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, '#fff8ec'); gr.addColorStop(0.55, '#f3e2c4'); gr.addColorStop(1, '#d9b98c');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(156,52,44,.92)'; g.fillRect(0, S * 0.60, S, 26); // cheatline
    g.fillStyle = 'rgba(255,220,150,.9)'; g.fillRect(0, S * 0.60 - 6, S, 5);
    g.strokeStyle = 'rgba(110,78,52,.45)'; g.lineWidth = 2;
    for (let x = 0; x <= S; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
    for (let y = 42; y < S; y += 86) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
    g.fillStyle = 'rgba(90,64,44,.65)';
    for (let x = 8; x < S; x += 16) for (const y of [42, 128, 214, 386, 472]) {
      g.beginPath(); g.arc(x, y + 5, 1.8, 0, 7); g.fill(); // rivets
    }
    g.fillStyle = '#8c3b2e'; g.font = 'bold 44px Georgia'; g.textAlign = 'center';
    g.fillText('SKY POST', S / 2, S * 0.38);
    g.font = 'bold 30px Georgia'; g.fillStyle = 'rgba(140,59,46,.85)';
    g.fillText('· 邮 ·', S / 2, S * 0.50);
    for (let i = 0; i < 160; i++) { // faint exhaust / dust shading, not grime noise
      g.fillStyle = 'rgba(150,110,72,.12)';
      g.beginPath(); g.arc(r() * S, S * 0.7 + r() * S * 0.3, 3 + r() * 12, 0, 7); g.fill();
    }
  }, 1, 1);
};
SC.makeWingTexture = function () {
  return SC.canvasTex(512, 1212, function (g, S, r) {
    const gr = g.createLinearGradient(0, 0, S, 0);
    gr.addColorStop(0, '#f7e8c8'); gr.addColorStop(0.18, '#fff6e2');
    gr.addColorStop(0.5, '#f2e2c2'); gr.addColorStop(0.82, '#fff6e2'); gr.addColorStop(1, '#f7e8c8');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(116,80,54,.5)'; g.lineWidth = 2.4;
    for (let x = 0; x <= S; x += 52) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); } // ribs
    for (let y = 64; y < S; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
    for (const cx of [S * 0.16, S * 0.84]) { // courier roundels near the tips
      g.fillStyle = '#b8433f'; g.beginPath(); g.arc(cx, S / 2, 58, 0, 7); g.fill();
      g.fillStyle = '#f6e7c6'; g.beginPath(); g.arc(cx, S / 2, 42, 0, 7); g.fill();
      g.fillStyle = '#8c3b2e'; g.font = 'bold 40px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('邮', cx, S / 2 + 2);
    }
    g.fillStyle = 'rgba(140,59,46,.85)'; g.fillRect(0, S - 26, S, 14); // trailing-edge band
  }, 1, 1);
};
