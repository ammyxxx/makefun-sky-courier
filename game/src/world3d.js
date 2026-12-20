// Low-poly 3D island valley: terrain, water, river, town, forest, peaks,
// clouds, runway and lantern rings. All geometry is procedural, no assets.
// Photoreal AI-generated seamless textures in game/assets/ (original, offline).
SC._photoCache = {};
SC.photoTex = function (name, rx, ry) {
  const key = name + '_' + rx + '_' + (ry || rx);
  if (SC._photoCache[key]) return SC._photoCache[key];
  const tex = new THREE.TextureLoader().load((SC.PHOTO_TEX && SC.PHOTO_TEX[name]) || ('assets/' + name + '.jpg'));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry || rx);
  tex.anisotropy = 8;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  SC._photoCache[key] = tex;
  return tex;
};
SC.buildScene = function () {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcf8a6e, 2600, 9800);

  // ---- sky dome with dusk gradient shader ----
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(12000, 24, 14),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTime: { value: 0 },
        uTop: { value: new THREE.Color(0x2a3f7d) },
        uMid: { value: new THREE.Color(0x7d5a8f) },
        uLow: { value: new THREE.Color(0xf58c52) },
        uSunDir: { value: new THREE.Vector3(0.72, 0.16, -0.55).normalize() },
        uSunCol: { value: new THREE.Color(0xff9e47) },
        uSunAmt: { value: 1 },
        uStarAmt: { value: 0.4 },
        uMoonDir: { value: new THREE.Vector3(-0.5, 0.55, -0.66).normalize() },
        uMoonAmt: { value: 0 },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'varying vec3 vP; uniform float uTime; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow;',
        'uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSunAmt; uniform float uStarAmt;',
        'uniform vec3 uMoonDir; uniform float uMoonAmt;',
        'void main(){',
        ' vec3 dir = normalize(vP); float h = dir.y;',
        ' vec3 col = h > 0.22 ? mix(uMid, uTop, smoothstep(0.22,0.75,h)) : mix(uLow, uMid, smoothstep(-0.04,0.22,h));',
        ' float s = max(dot(dir, uSunDir), 0.0);',
        ' col += uSunCol * pow(s, 14.0) * 0.5 * uSunAmt;',
        ' col += uSunCol * pow(s, 220.0) * 1.5 * uSunAmt;',
        ' float m = max(dot(dir, uMoonDir), 0.0);',
        ' col += vec3(0.92,0.95,1.0) * smoothstep(0.9993,0.9997,m) * uMoonAmt;',
        ' col += vec3(0.55,0.65,0.9) * pow(m, 90.0) * 0.22 * uMoonAmt;',
        ' float star = step(0.9985, fract(sin(dot(floor(dir.xz*220.0)+floor(dir.y*220.0), vec2(12.9898,78.233)))*43758.5453));',
        ' col += vec3(1.0,0.97,0.88) * star * smoothstep(0.12,0.55,h) * uStarAmt * (0.6+0.4*sin(uTime*2.0+h*40.0));',
        ' gl_FragColor = vec4(col, 1.0); }',
      ].join('\n'),
    }));
  scene.add(sky);

  // ---- lights: warm low sun + hemisphere fill ----
  const sun = new THREE.DirectionalLight(0xffc98a, 2.6);
  sun.position.set(3600, 1500, -2800);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -1600; sun.shadow.camera.right = 1600;
  sun.shadow.camera.top = 1600; sun.shadow.camera.bottom = -1600;
  sun.shadow.camera.far = 12000; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 2.6;
  scene.add(sun); scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0x8fa5d8, 0x5a4638, 1.05);
  const amb = new THREE.AmbientLight(0xffd9b0, 0.22);
  scene.add(hemi); scene.add(amb);

  // ---- terrain: displaced plane, vertex colours, flat shading ----
  const SIZE = SC.WORLD.size, SEG = 176;
  const terrGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  terrGeo.rotateX(-Math.PI / 2);
  const pos = terrGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const terrBase = []; // [x,z,h,patch,slope] for seasonal recolouring
  const cSand = new THREE.Color(0xf0d9a0), cGrass = new THREE.Color(0x9fd47e),
    cMeadow = new THREE.Color(0xc4dc82), cForest = new THREE.Color(0x5da36a),
    cAlpine = new THREE.Color(0xa9bd8e), cRock = new THREE.Color(0xb9c0cf),
    cSnow = new THREE.Color(0xffffff), cField = new THREE.Color(0xdcc878),
    tmpC = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = SC.terrainHeight(x, z);
    pos.setY(i, h);
    const patch = SC.fbm(x * 0.0013 + 9.1, z * 0.0013 - 3.7, 3);
    const slope = SC.terrainSlope(x, z);
    if (h < 30) tmpC.copy(cSand).lerp(cGrass, SC.clamp((h - 18) / 22, 0, 1) * 0.55);
    else if (h < 120) {
      tmpC.copy(cGrass).lerp(cMeadow, SC.clamp((patch - 0.32) * 2.2, 0, 1));
      if (patch > 0.66 && slope < 0.22) { // cultivated fields on flat lowland only
        tmpC.lerp(cField, 0.75);
        tmpC.multiplyScalar(0.92 + 0.12 * Math.abs(Math.sin((x + z * 0.35) * 0.045)));
      }
    }
    else if (h < 300) tmpC.copy(cGrass).lerp(cForest, SC.clamp((h - 120) / 150, 0, 1) * (0.45 + patch * 0.55));
    else if (h < 470) tmpC.copy(cForest).lerp(cAlpine, SC.clamp((h - 300) / 170, 0, 1));
    else tmpC.copy(cAlpine).lerp(cSnow, SC.clamp((h - 470) / 150, 0, 1));
    // bare rock only on genuinely steep faces, pale and partial
    if (slope > 0.62 && h > 90) tmpC.lerp(cRock, Math.min(0.6, (slope - 0.62) * 1.15));
    terrBase.push([x, z, h, patch, slope]);
    const jitter = 0.965 + SC.fbm(x * 0.006, z * 0.006, 2) * 0.07;
    colors[i * 3] = tmpC.r * jitter; colors[i * 3 + 1] = tmpC.g * jitter; colors[i * 3 + 2] = tmpC.b * jitter;
  }
  terrGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrGeo.computeVertexNormals();
  const groundTex = SC.photoTex('grass', 34, 34);
  const rockTex = SC.photoTex('rock', 34, 34);
  const terrMat = new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: false, roughness: 0.92, metalness: 0,
    map: groundTex, bumpMap: groundTex, bumpScale: 0.22,
  });
  // Rock photo is sampled at ~1.4 km per tile (two rotated layers), heavily
  // desaturated/lightened, and only blended in on steep faces above the
  // treeline; summits go to snow. No dense pebble tiling anywhere.
  const terrUniforms = { uSnowY: { value: 505 }, uGroundTint: { value: new THREE.Color(1, 1, 1) },
    uSnowAmbient: { value: 1 }, uSnowCover: { value: 0 } };
  terrMat.onBeforeCompile = function (shader) {
    shader.uniforms.uRockTex = { value: rockTex };
    shader.uniforms.uSnowY = terrUniforms.uSnowY;
    shader.uniforms.uGroundTint = terrUniforms.uGroundTint;
    shader.uniforms.uSnowAmbient = terrUniforms.uSnowAmbient;
    shader.uniforms.uSnowCover = terrUniforms.uSnowCover;
    shader.vertexShader = 'varying vec3 vWPos; varying vec3 vWNormal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vWPos = (modelMatrix * vec4(position, 1.0)).xyz;' +
      '\n vWNormal = normalize(mat3(modelMatrix) * normal);');
    shader.fragmentShader = 'uniform sampler2D uRockTex; uniform float uSnowY; uniform vec3 uGroundTint; uniform float uSnowAmbient; uniform float uSnowCover; varying vec3 vWPos; varying vec3 vWNormal;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', [
        'vec4 grassTexel = texture2D(map, vMapUv);',
        'vec2 rockUvA = vMapUv * 0.115;',
        'vec2 rockUvB = mat2(0.72, -0.69, 0.69, 0.72) * vMapUv * 0.043;',
        'vec3 rockRaw = mix(texture2D(uRockTex, rockUvA).rgb, texture2D(uRockTex, rockUvB).rgb, 0.45);',
        'float rockLum = dot(rockRaw, vec3(0.333));',
        'vec3 rockCol = mix(vec3(rockLum), rockRaw, 0.34);',
        'rockCol = mix(rockCol, vec3(0.80, 0.83, 0.88), 0.42);',
        'float breakup = 0.5 + 0.5 * sin(vWPos.x * 0.010 + sin(vWPos.z * 0.012) * 2.1) * sin(vWPos.z * 0.0085 + sin(vWPos.x * 0.007) * 1.7);',
        'float steep = 1.0 - smoothstep(0.60, 0.86, normalize(vWNormal).y);',
        'float rockFactor = steep * smoothstep(110.0, 300.0, vWPos.y);',
        'rockFactor = max(rockFactor, smoothstep(450.0, 620.0, vWPos.y + (breakup - 0.5) * 160.0) * 0.38 * (0.35 + steep));',
        'float snowFactor = smoothstep(uSnowY, uSnowY + 145.0, vWPos.y + (breakup - 0.5) * 190.0) * smoothstep(0.30, 0.72, normalize(vWNormal).y);',
        'rockFactor *= 1.0 - snowFactor * 0.85;',
        'float grassLum = dot(grassTexel.rgb, vec3(0.333));',
        'vec3 grassSoft = mix(vec3(grassLum), grassTexel.rgb, 0.55) * 2.05 + 0.16;',
        'vec3 groundCol = mix(grassSoft, rockCol * 1.5, clamp(rockFactor, 0.0, 0.82));',
        'groundCol = mix(groundCol, vec3(1.03, 1.04, 1.07) * (0.93 + 0.07 * breakup), snowFactor);',
        'groundCol *= mix(1.0, uSnowAmbient, max(snowFactor, uSnowCover));',
        'diffuseColor.rgb *= groundCol * uGroundTint;'].join('\n'));
  };
  const terrain = new THREE.Mesh(terrGeo, terrMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // ---- sea + river ribbon ----
  const waterTex = SC.photoTex('water', 30, 30);
  const waterNorm = SC.makeWaterNormalTexture();
  const riverNorm = waterNorm.clone(); riverNorm.needsUpdate = true; riverNorm.repeat.set(3, 42);
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(24000, 24000),
    new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.98, roughness: 0.28, metalness: 0.08, map: waterTex, normalMap: waterNorm, normalScale: new THREE.Vector2(0.4, 0.4), emissive: 0x24304e, emissiveIntensity: 0.4 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = 16;
  const seaMat = sea.material;
  scene.add(sea);
  const riverPts = [];
  for (let z = -4200; z <= 4200; z += 160) riverPts.push(new THREE.Vector3(SC.riverX(z), 24, z));
  const riverCurve = new THREE.CatmullRomCurve3(riverPts);
  const river = new THREE.Mesh(
    new THREE.TubeGeometry(riverCurve, 90, 88, 6, false),
    new THREE.MeshStandardMaterial({ color: 0xf2f8ff, transparent: true, opacity: 0.96, roughness: 0.28, metalness: 0.08, map: waterTex, normalMap: riverNorm, normalScale: new THREE.Vector2(0.5, 0.5), emissive: 0x201c38, emissiveIntensity: 0.2 }));
  river.scale.y = 0.14;
  const riverMat = river.material;
  scene.add(river);

  // ---- forest: three species, layered canopies with alpha leaf textures ----
  // Pines: stacked drooping branch skirts. Broadleaf: clustered round crowns.
  // Willows: drooping strand curtains along the river. No ice-cream cones.
  const rand = SC.rng(20261220);
  const spots = { pine: [], broad: [], willow: [] };
  let guard = 0;
  while (spots.pine.length + spots.broad.length + spots.willow.length < 1150 && guard++ < 30000) {
    const x = (rand() - 0.5) * 7800, z = (rand() - 0.5) * 7800;
    const h = SC.terrainHeight(x, z);
    if (h < 38 || h > 320) continue;
    // no trees on steep faces or on sharp crests/hollows where the mesh
    // would swallow or strand the trunk (anti clip-through / floating)
    if (SC.terrainSlope(x, z) > 0.36) continue;
    let lo = h, hi = h;
    for (const o of [[30, 0], [-30, 0], [0, 30], [0, -30]]) {
      const nh = SC.terrainHeight(x + o[0], z + o[1]);
      lo = Math.min(lo, nh); hi = Math.max(hi, nh);
    }
    if (hi - lo > 21) continue;
    if (Math.abs(x) < 260 && Math.abs(z) < 900) continue;
    if (Math.hypot(x - 520, z - 620) < 540) continue;
    const riverD = Math.abs(x - SC.riverX(z));
    if (riverD < 120) continue;
    const s = 0.8 + rand() * 1.05, rot = rand() * Math.PI * 2, tint = rand();
    if (riverD < 330 && h < 120 && rand() < 0.72) spots.willow.push({ x, z, h, s: s * 1.05, rot, tint });
    else if (h > 185 || rand() < 0.42) spots.pine.push({ x, z, h, s, rot, tint });
    else spots.broad.push({ x, z, h, s, rot, tint });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
    v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const canopyMeshes = []; // {im, list, kind} for seasonal recolouring
  const treeMeshes = []; // every instanced tree part, for spring density trim
  function instanced(geo, mat, list, place, shadow, kind) {
    if (kind) canopyMeshes.push({ im: null, list, kind });
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    treeMeshes.push({ im, list });
    list.forEach(function (t, i) { place(t, i, im); });
    im.count = list.length;
    if (shadow) im.castShadow = true;
    scene.add(im);
    if (kind) canopyMeshes[canopyMeshes.length - 1].im = im;
    return im;
  }
  function put(im, i, t, dx, dy, dz, sx, sy, sz, tiltZ) {
    const c = Math.cos(t.rot), sn = Math.sin(t.rot);
    e.set(0, t.rot, tiltZ || 0); q.setFromEuler(e);
    v.set(t.x + (dx * c - dz * sn) * t.s, t.h + dy * t.s, t.z + (dx * sn + dz * c) * t.s);
    sc.set(sx * t.s, sy * t.s, sz * t.s);
    m4.compose(v, q, sc); im.setMatrixAt(i, m4);
  }
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1, map: SC.makeBarkTexture() });
  const trunkGeo = new THREE.CylinderGeometry(1.7, 3.1, 30, 6);
  trunkGeo.translate(0, 15, 0);
  for (const kind of ['pine', 'broad', 'willow']) {
    instanced(trunkGeo, barkMat, spots[kind], function (t, i, im) {
      put(im, i, t, 0, -7, 0, 1, kind === 'pine' ? 1.32 : 1.02, 1, (t.tint - 0.5) * 0.05);
    }, false);
  }
  // pine: 4 drooping branch skirts, frilly alpha needle texture, narrowing up
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.95, alphaTest: 0.32, side: THREE.DoubleSide,
    map: SC.makeNeedleTexture(), emissive: 0x1c2e1a, emissiveIntensity: 0.25,
  });
  const skirtGeo = new THREE.ConeGeometry(1, 1, 9, 1, true);
  skirtGeo.translate(0, -0.28, 0); // droop below its anchor
  const pineLayers = [[30, 22, 32], [24, 20, 47], [17.5, 18, 61], [10.5, 20, 74]];
  for (const L of pineLayers) {
    instanced(skirtGeo, pineMat, spots.pine, function (t, i, im) {
      put(im, i, t, 0, L[2], 0, L[0], L[1], L[0]);
      col.setHSL(0.36 + t.tint * 0.03, 0.42, 0.30 + t.tint * 0.13);
      im.setColorAt(i, col);
    }, true, 'pine');
  }
  // broadleaf: 4 overlapping leaf-cluster blobs = irregular round crown
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.95, alphaTest: 0.3, flatShading: true,
    map: SC.makeLeafTexture(), emissive: 0x24331a, emissiveIntensity: 0.22,
  });
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  { // rumple the blob so crowns are not billiard balls
    const bp = blobGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const n = 0.82 + SC.hash(Math.round(bp.getX(i) * 40), Math.round(bp.getY(i) * 40) + Math.round(bp.getZ(i) * 40)) * 0.4;
      bp.setXYZ(i, bp.getX(i) * n, bp.getY(i) * n * 0.86, bp.getZ(i) * n);
    }
    blobGeo.computeVertexNormals();
  }
  const broadBlobs = [[0, 52, 0, 27], [-15, 42, 6, 19], [16, 44, -5, 20], [2, 66, 3, 19], [-6, 38, -14, 15]];
  for (const B of broadBlobs) {
    instanced(blobGeo, leafMat, spots.broad, function (t, i, im) {
      const jx = (SC.hash(i, B[1]) - 0.5) * 7, jz = (SC.hash(B[1], i) - 0.5) * 7;
      put(im, i, t, B[0] + jx, B[1], B[2] + jz, B[3], B[3] * 0.92, B[3]);
      col.setHSL(0.27 + t.tint * 0.07, 0.5, 0.34 + t.tint * 0.16);
      im.setColorAt(i, col);
    }, true, 'broad');
  }
  // willow: drooping strand curtain + soft top blob, by the river
  const willowMat = new THREE.MeshStandardMaterial({
    color: 0xd8e8b0, roughness: 0.95, alphaTest: 0.24, side: THREE.DoubleSide,
    map: SC.makeWillowTexture(), emissive: 0x2a3316, emissiveIntensity: 0.25,
  });
  const curtainGeo = new THREE.CylinderGeometry(0.55, 1, 1, 10, 1, true);
  curtainGeo.translate(0, -0.5, 0);
  instanced(curtainGeo, willowMat, spots.willow, function (t, i, im) {
    put(im, i, t, 0, 62, 0, 25, 52, 25);
    col.setHSL(0.24 + t.tint * 0.04, 0.45, 0.42 + t.tint * 0.12);
    im.setColorAt(i, col);
  }, true, 'willow');
  instanced(blobGeo, leafMat, spots.willow, function (t, i, im) {
    put(im, i, t, 0, 64, 0, 21, 15, 21);
    col.setHSL(0.25 + t.tint * 0.04, 0.48, 0.4 + t.tint * 0.12);
    im.setColorAt(i, col);
  }, true, 'willow');


  // ---- town: instanced houses with lit windows near the home valley ----
  SC.townSpots = [];
  const wallCols = [0xe8e2d4, 0xf2e2c0, 0xcbb49c, 0xd9c4a8];
  const roofCols = [0xffffff, 0xf5ddcc, 0xe9c9b4, 0xfff0e2];
  const wallTex = SC.makeWallTexture(), roofTex = SC.photoTex('roof', 5, 2);
  const windowMat = new THREE.MeshBasicMaterial({ map: SC.makeWindowTexture(), transparent: true, alphaTest: 0.4 });
  const houses = [];
  for (let i = 0; i < 72 && houses.length < 58; i++) {
    const a = rand() * Math.PI * 2, d = 90 + Math.pow(rand(), 0.7) * 520;
    const x = 520 + Math.cos(a) * d, z = 620 + Math.sin(a) * d * 0.8;
    if (Math.abs(x) < 240 && Math.abs(z) < 880) continue;
    const h = SC.terrainHeight(x, z);
    if (h < 34 || h > 185) continue;
    if (SC.terrainSlope(x, z) > 0.3) continue;
    const baseH = Math.min(h, SC.terrainHeight(x - 30, z), SC.terrainHeight(x + 30, z),
      SC.terrainHeight(x, z - 30), SC.terrainHeight(x, z + 30));
    houses.push({ x, z, y: baseH + 1, w: 34 + rand() * 34, hh: 26 + rand() * 30,
      dep: 34 + rand() * 26, rot: rand() * Math.PI * 2, ci: i % 4 });
    SC.townSpots.push({ x, z });
  }
  {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const parts = [
      // [geometry, material, local offset fn, scale fn, colour fn, castShadow]
      [unitBox, new THREE.MeshStandardMaterial({ color: 0x8d8478, flatShading: true, roughness: 1 }),
        hs => [0, -13, 0], hs => [hs.w + 8, 30, hs.dep + 8], null, false],
      [unitBox, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.88, map: wallTex, bumpMap: wallTex, bumpScale: 0.7 }),
        hs => [0, hs.hh / 2, 0], hs => [hs.w, hs.hh, hs.dep], hs => wallCols[hs.ci], true],
      [new THREE.ConeGeometry(0.78, 1, 4),
        new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.78, map: roofTex, bumpMap: roofTex, bumpScale: 1.1 }),
        hs => [0, hs.hh * 1.42, 0, Math.PI / 4],
        hs => [hs.w, hs.hh * 0.85, hs.dep], hs => roofCols[hs.ci], true],
      [new THREE.PlaneGeometry(1, 1), windowMat,
        hs => [0, hs.hh * 0.52, hs.dep / 2 + 0.7], hs => [hs.w * 0.62, hs.hh * 0.34, 1], null, false],
    ];
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part[0], part[1], Math.max(1, houses.length));
      houses.forEach(function (hs, i) {
        const off = part[2](hs), scl = part[3](hs);
        const c = Math.cos(hs.rot), sn = Math.sin(hs.rot);
        e.set(0, hs.rot + (off[3] || 0), 0); q.setFromEuler(e);
        v.set(hs.x + off[0] * c + off[2] * sn, hs.y + off[1], hs.z - off[0] * sn + off[2] * c);
        sc.set(scl[0], scl[1], scl[2]);
        m4.compose(v, q, sc); im.setMatrixAt(i, m4);
        if (part[4]) im.setColorAt(i, col.set(part[4](hs)));
      });
      im.count = houses.length;
      im.castShadow = part[5]; im.receiveShadow = true;
      scene.add(im);
    }
  }

  // ---- distant ranges: irregular multi-peak ridges, never cones ----
  // Each summit is a displaced radial mesh: harmonic radius noise, gullies,
  // a leaning apex and an irregular snowline; two shoulder peaks per range.
  function peakGeometry(seed) {
    const geo = new THREE.CylinderGeometry(0.015, 1, 1, 48, 16, false);
    const pp = geo.attributes.position;
    const cols = new Float32Array(pp.count * 3);
    const cLow = new THREE.Color(0x50665c), cMid = new THREE.Color(0x7e8aa3),
      cHigh = new THREE.Color(0xb4bfd2), cSnowP = new THREE.Color(0xfff6ec), tc = new THREE.Color();
    for (let i = 0; i < pp.count; i++) {
      let vx = pp.getX(i), vy = pp.getY(i), vz = pp.getZ(i);
      const t = vy + 0.5; // 0 base -> 1 summit
      const ang = Math.atan2(vz, vx) + t * 0.55 * Math.sin(seed * 1.3); // ridges twist as they rise
      const r0 = Math.hypot(vx, vz);
      if (r0 > 0.001) {
        const harm = 0.70 + 0.30 * Math.sin(ang * 3 + seed)
          + 0.20 * Math.sin(ang * 7 + seed * 2.3)
          + 0.11 * Math.sin(ang * 13 + seed * 4.1)
          + 0.18 * Math.sin(ang * 9 + t * 6.0 + seed) * (1 - t)
          - 0.16 * Math.pow(Math.max(0, Math.sin(ang * 5 + seed * 1.7)), 3) * (1 - t);
        const profile = Math.pow(1 - t, 1.18 + 0.22 * Math.sin(seed * 2.2)) * Math.max(0.18, harm);
        vy += (Math.sin(ang * 6 + seed * 3.1) * 0.045 + Math.sin(ang * 11 + seed) * 0.025) * (1 - t) * t * 4;
        vx = Math.cos(ang) * profile; vz = Math.sin(ang) * profile;
      }
      vx += Math.sin(seed * 3.7) * 0.16 * t * t; // leaning summit
      vz += Math.cos(seed * 2.9) * 0.13 * t * t;
      pp.setXYZ(i, vx, vy, vz);
      const snowLine = 0.60 + 0.13 * Math.sin(ang * 4 + seed * 5.3) + 0.06 * Math.sin(ang * 11 + seed);
      if (t < 0.30) tc.copy(cLow).lerp(cMid, SC.clamp((t - 0.12) / 0.2, 0, 1));
      else if (t < snowLine) tc.copy(cMid).lerp(cHigh, SC.clamp((t - 0.3) / 0.3, 0, 1));
      else tc.copy(cHigh).lerp(cSnowP, SC.clamp((t - snowLine) / 0.16, 0, 1));
      const shade = 0.92 + SC.hash(i, seed * 10) * 0.14;
      cols[i * 3] = tc.r * shade; cols[i * 3 + 1] = tc.g * shade; cols[i * 3 + 2] = tc.b * shade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    return geo;
  }
  const peakMat = new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.96,
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.35;
    const d = 5700 + SC.hash(i, 3) * 1300;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    const hgt = 950 + SC.hash(i, 5) * 750, rad = 1250 + SC.hash(i, 9) * 650;
    const cluster = [
      [0, 0, 1, 1, i * 1.37 + 0.6],
      [rad * 0.78, rad * 0.30, 0.62, 0.72, i * 2.11 + 4.2],
      [-rad * 0.72, rad * 0.42, 0.5, 0.8, i * 1.73 + 8.9],
      [rad * 0.25, -rad * 0.68, 0.42, 0.62, i * 2.57 + 2.8],
    ];
    for (const c of cluster) {
      const peak = new THREE.Mesh(peakGeometry(c[4]), peakMat);
      const ph = hgt * c[2], pr = rad * c[3];
      peak.scale.set(pr, ph, pr * (0.78 + SC.hash(i, c[4]) * 0.3));
      const px = cx + Math.cos(a + 1.57) * c[0] + Math.cos(a) * c[1];
      const pz = cz + Math.sin(a + 1.57) * c[0] + Math.sin(a) * c[1];
      peak.position.set(px, ph / 2 - 90, pz); // base sunk below sea/terrain
      peak.rotation.y = SC.hash(i, 11) * 3 + c[4];
      scene.add(peak);
    }
  }

  // ---- clouds: volumetric dusk cumulus, layered by altitude ----
  // Each cloud = shadow base + mauve mid layer + warm-lit crown puffs,
  // so it reads as a lit volume, not a flat white sticker.
  const clouds = new THREE.Group();
  const cloudMats = []; // {mat, base:Color, op} for day-cycle tinting
  const cloudTexes = [SC.makeCloudSprite(9101), SC.makeCloudSprite(9202), SC.makeCloudSprite(9303), SC.makeCloudSprite(9404)];
  const addCloud = function (cx, cy, cz, baseW, seedTone) {
    const cloud = new THREE.Group();
    // autumn-dusk opacity targets by distance tier (GPT screenshot review):
    // mid clouds 0.25-0.32, far clouds 0.12-0.16, belly -> crown
    const tier = (Math.hypot(cx, cz) > 3600 || cy > 1450) ? 'far' : 'mid';
    const tierOpacity = tier === 'far' ? [0.12, 0.14, 0.16] : [0.25, 0.29, 0.32];
    const layers = [
      // [count, yOff, wMul, opacity, color] back-to-front
      [3, -0.10, 1.15, 0.25, 0x8d7bb8], // purple-grey shadow belly
      [4, 0.0, 1.0, 0.40, 0xd9a7b8],    // mauve body
      [3, 0.13, 0.72, 0.50, 0xffe3c4],  // warm dusk-lit crown
    ];
    layers.forEach(function (L, li) {
      for (let k = 0; k < L[0]; k++) {
        const f = L[0] === 1 ? 0.5 : k / (L[0] - 1);
        const mat = new THREE.SpriteMaterial({
          map: cloudTexes[Math.floor(rand() * 4)],
          transparent: true, depthWrite: false, fog: false,
          opacity: L[3] * (0.8 + rand() * 0.4),
          color: new THREE.Color(L[4]).offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.05 + seedTone),
          rotation: (rand() - 0.5) * 0.16,
        });
        const spr = new THREE.Sprite(mat);
        const w = baseW * L[2] * (0.55 + Math.sin(f * Math.PI) * 0.6) * (0.85 + rand() * 0.4);
        spr.scale.set(w, w * (0.46 + rand() * 0.16), 1);
        spr.position.set((f - 0.5) * baseW * 1.05 + (rand() - 0.5) * baseW * 0.14,
          L[1] * baseW + Math.sin(f * Math.PI) * baseW * 0.07 + (rand() - 0.5) * 36,
          (li - 1) * 130 + (rand() - 0.5) * 120);
        spr.renderOrder = 6 + li;
        cloudMats.push({ mat, base: mat.color.clone(), op: mat.opacity, spr,
          sx: spr.scale.x, sy: spr.scale.y, tier, target: tierOpacity[li],
          duskScale: tier === 'far' ? 0.68 : 0.76 });
        cloud.add(spr);
      }
    });
    cloud.position.set(cx, cy, cz);
    cloud.userData.speed = 5 + rand() * 10;
    clouds.add(cloud);
  };
  // hero clouds over the valley so the sky always has layered cumulus
  addCloud(-2300, 1250, -3800, 1150, 0.01);
  addCloud(1950, 1400, -4300, 1350, 0);
  addCloud(-300, 1600, -5600, 1750, -0.01);
  addCloud(3100, 1150, -2600, 900, 0.02);
  addCloud(-3500, 1500, -2200, 1100, 0);
  addCloud(800, 1120, -3400, 780, 0.02);
  // scattered field, stratified: low small / mid / high large, sizes vary widely
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2, d = 1300 + rand() * 4200;
    const tier = rand();
    const cy = tier < 0.35 ? 680 + rand() * 260 : tier < 0.75 ? 950 + rand() * 380 : 1350 + rand() * 480;
    const baseW = (tier < 0.35 ? 620 : tier < 0.75 ? 900 : 1350) * (0.7 + rand() * 0.8);
    addCloud(Math.cos(a) * d, cy, Math.sin(a) * d, baseW, (rand() - 0.5) * 0.03);
  }
  // thin high cirrus: long wispy streaks, faint warm pink
  const cirrusTex = SC.makeCirrusTexture();
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.SpriteMaterial({
      map: cirrusTex, transparent: true, depthWrite: false, fog: false,
      opacity: 0.2 + rand() * 0.16, color: 0xf2b8c4, rotation: (rand() - 0.5) * 0.06,
    });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(2600 + rand() * 2400, 170 + rand() * 150, 1);
    spr.renderOrder = 5;
    cloudMats.push({ mat, base: mat.color.clone(), op: mat.opacity, spr,
      sx: spr.scale.x, sy: spr.scale.y, tier: 'far', target: 0.14, duskScale: 0.68 });
    const a = rand() * Math.PI * 2, d = 2800 + rand() * 3600;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * d, 1750 + rand() * 650, Math.sin(a) * d);
    holder.userData.speed = 4 + rand() * 6;
    holder.add(spr);
    clouds.add(holder);
  }
  // low mist sheets drifting over river and valley floor
  const mistTex = SC.makeMistTexture();
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.SpriteMaterial({
      map: mistTex, transparent: true, depthWrite: false, fog: false,
      opacity: 0.13 + rand() * 0.13, color: 0xf3cfba,
    });
    const spr = new THREE.Sprite(mat);
    const z = -3600 + rand() * 7200;
    spr.scale.set(800 + rand() * 900, 70 + rand() * 70, 1); spr.renderOrder = 8;
    cloudMats.push({ mat, base: mat.color.clone(), op: mat.opacity, spr,
      sx: spr.scale.x, sy: spr.scale.y, tier: 'far', target: 0.16, duskScale: 0.68 });
    const holder = new THREE.Group();
    holder.position.set(SC.riverX(z) + (rand() - 0.5) * 420, 105 + rand() * 80, z);
    holder.userData.speed = 3 + rand() * 6;
    holder.add(spr);
    clouds.add(holder);
  }
  scene.add(clouds);


  // ---- runway with markings + lantern edge lights ----
  const runway = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(SC.WORLD.runwayWid, 4, SC.WORLD.runwayLen),
    new THREE.MeshStandardMaterial({ color: 0x767c88, roughness: 0.94, map: SC.makeAsphaltTexture(), bumpMap: SC.makeAsphaltTexture(), bumpScale: 0.3 }));
  strip.position.y = 25; strip.receiveShadow = true;
  runway.add(strip);
  const markMat = new THREE.MeshBasicMaterial({ color: 0xf5f2e8, polygonOffset: true, polygonOffsetFactor: -2 });
  for (let z = -470; z < 500; z += 110) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(8, 55), markMat);
    dash.rotation.x = -Math.PI / 2; dash.position.set(0, 27.4, z);
    runway.add(dash);
  }
  for (const ex of [-42, 42]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(3, SC.WORLD.runwayLen),
      new THREE.MeshBasicMaterial({ color: 0xffd98a, polygonOffset: true, polygonOffsetFactor: -2 }));
    edge.rotation.x = -Math.PI / 2; edge.position.set(ex, 27.4, 0);
    runway.add(edge);
  }
  const lampSpots = [];
  for (let z = -500; z <= 500; z += 125) for (const ex of [-62, 62]) lampSpots.push([ex, z]);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe9a3 });
  const lampIM = new THREE.InstancedMesh(new THREE.SphereGeometry(5.5, 10, 8),
    lampMat, lampSpots.length);
  const postIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.4, 1.4, 9, 5),
    new THREE.MeshStandardMaterial({ color: 0x4a3a2c }), lampSpots.length);
  lampSpots.forEach(function (sp, i) {
    m4.makeTranslation(sp[0], 34, sp[1]); lampIM.setMatrixAt(i, m4);
    m4.makeTranslation(sp[0], 29, sp[1]); postIM.setMatrixAt(i, m4);
  });
  runway.add(lampIM); runway.add(postIM);
  scene.add(runway);


  // ---- seasonal props: spring flowers / summer pond / autumn litter /
  // winter snowmen. Only the active season's group is visible. ----
  const seasonGroups = { spring: new THREE.Group(), summer: new THREE.Group(),
    autumn: new THREE.Group(), winter: new THREE.Group() };
  const srand = SC.rng(777001);
  function groundSpot(minH, maxH, maxSlope, spread) {
    for (let i = 0; i < 60; i++) {
      const x = (srand() - 0.5) * spread, z = (srand() - 0.5) * spread;
      const h = SC.terrainHeight(x, z);
      if (h < minH || h > maxH) continue;
      if (SC.terrainSlope(x, z) > maxSlope) continue;
      if (Math.abs(x) < 200 && Math.abs(z) < 820) continue; // runway
      if (Math.abs(x - SC.riverX(z)) < 130) continue; // river
      return { x, z, h };
    }
    return null;
  }
  { // spring: flower drifts — instanced blossom dots + green tufts
    const N = 900;
    const blossom = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.6, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: 0x331a22, emissiveIntensity: 0.35 }), N);
    const tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(5, 9, 6),
      new THREE.MeshStandardMaterial({ color: 0x6fbf5a, roughness: 1 }), N);
    const flowerCols = [0xffb7d5, 0xffffff, 0xffe27a, 0xff9ec4, 0xf6c8ff];
    let placed = 0;
    while (placed < N) {
      const c = groundSpot(36, 240, 0.3, 5200);
      if (!c) break;
      const cluster = 6 + Math.floor(srand() * 10);
      for (let k = 0; k < cluster && placed < N; k++, placed++) {
        const x = c.x + (srand() - 0.5) * 150, z = c.z + (srand() - 0.5) * 150;
        const h = SC.terrainHeight(x, z);
        e.set(0, srand() * 3, 0); q.setFromEuler(e);
        v.set(x, h + 4.5, z); const fs = 0.8 + srand() * 1.1; sc.set(fs, fs, fs);
        m4.compose(v, q, sc); blossom.setMatrixAt(placed, m4);
        blossom.setColorAt(placed, col.set(flowerCols[Math.floor(srand() * flowerCols.length)]));
        v.set(x, h + 2, z); sc.set(fs, fs, fs);
        m4.compose(v, q, sc); tuft.setMatrixAt(placed, m4);
      }
    }
    blossom.count = tuft.count = placed;
    seasonGroups.spring.add(blossom); seasonGroups.spring.add(tuft);
  }
  { // summer: ponds in low hollows with stone rims
    const pondMat = new THREE.MeshStandardMaterial({ color: 0x438f91, transparent: true,
      opacity: 0.92, roughness: 0.08, metalness: 0.1, map: waterTex, normalMap: waterNorm,
      normalScale: new THREE.Vector2(0.35, 0.35), emissive: 0x1c2c40, emissiveIntensity: 0.35 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 1, flatShading: true });
    const pondSpots = [[-1250, -950], [1050, 1450], [-700, 2100], [1650, -1750]];
    for (const ps of pondSpots) {
      const h = SC.terrainHeight(ps[0], ps[1]);
      const R = 150 + srand() * 90;
      const pond = new THREE.Mesh(new THREE.CircleGeometry(R, 28), pondMat);
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(ps[0], h + 3.5, ps[1]);
      pond.receiveShadow = true;
      seasonGroups.summer.add(pond);
      const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(7, 0), stoneMat, 26);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + srand() * 0.2;
        const x = ps[0] + Math.cos(a) * R * (0.98 + srand() * 0.1);
        const z = ps[1] + Math.sin(a) * R * (0.98 + srand() * 0.1);
        e.set(srand(), srand() * 3, srand()); q.setFromEuler(e);
        v.set(x, SC.terrainHeight(x, z) + 2, z);
        const ss = 0.7 + srand() * 1.2; sc.set(ss, ss * 0.7, ss);
        m4.compose(v, q, sc); stones.setMatrixAt(i, m4);
      }
      seasonGroups.summer.add(stones);
    }
    seasonGroups.summer.userData.pondMat = pondMat;
  }
  let fallingLeaves = null;
  { // autumn: leaf litter discs on the ground + gentle falling leaves
    const N = 1100;
    const litter = new THREE.InstancedMesh(new THREE.CircleGeometry(9, 7),
      new THREE.MeshStandardMaterial({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }), N);
    const leafCols = [0xd97b2e, 0xe8a33d, 0xc4502a, 0xe8c84a, 0xb85c2e];
    let placed = 0;
    while (placed < N) {
      const c = groundSpot(36, 300, 0.34, 6000);
      if (!c) break;
      e.set(-Math.PI / 2, 0, srand() * 3); q.setFromEuler(e);
      v.set(c.x, c.h + 1.6, c.z);
      const ls = 0.7 + srand() * 1.6; sc.set(ls, ls, ls);
      m4.compose(v, q, sc); litter.setMatrixAt(placed, m4);
      litter.setColorAt(placed, col.set(leafCols[Math.floor(srand() * leafCols.length)]));
      placed++;
    }
    litter.count = placed;
    seasonGroups.autumn.add(litter);
    const LN = 260, lpos = new Float32Array(LN * 3);
    for (let i = 0; i < LN; i++) {
      lpos[i * 3] = (srand() - 0.5) * 3600;
      lpos[i * 3 + 1] = 120 + srand() * 620;
      lpos[i * 3 + 2] = (srand() - 0.5) * 3600;
    }
    const lgeo = new THREE.BufferGeometry();
    lgeo.setAttribute('position', new THREE.BufferAttribute(lpos, 3));
    fallingLeaves = new THREE.Points(lgeo, new THREE.PointsMaterial({
      color: 0xe89a3d, size: 7, transparent: true, opacity: 0.85, depthWrite: false }));
    seasonGroups.autumn.add(fallingLeaves);
  }
  { // winter: snowmen by the village and runway
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    snowMat.color.multiplyScalar(1.12); // snowmen read +12% brighter locally
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xe8762a, roughness: 0.7 });
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x22242c, roughness: 0.6 });
    const scarfCols = [0xc23b3b, 0x2e7d6b, 0x3b5fc2, 0xe8a33d];
    const spotsW = [[300, 480], [760, 760], [180, -620], [-260, 700], [620, 320], [-420, -380]];
    spotsW.forEach(function (sp, idx) {
      const g = new THREE.Group();
      const h = SC.terrainHeight(sp[0], sp[1]);
      const s = 1.5 + srand() * 0.7;
      const base = new THREE.Mesh(new THREE.SphereGeometry(17, 14, 11), snowMat);
      base.position.y = 13; base.scale.y = 0.82; base.castShadow = true;
      const mid = new THREE.Mesh(new THREE.SphereGeometry(12, 14, 11), snowMat);
      mid.position.y = 33; mid.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(8.5, 14, 11), snowMat);
      head.position.y = 49; head.castShadow = true;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(2.2, 11, 8), carrotMat);
      nose.rotation.x = Math.PI / 2; nose.position.set(0, 49, 11);
      g.add(base); g.add(mid); g.add(head); g.add(nose);
      for (const ex of [-3, 3]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 6), coalMat);
        eye.position.set(ex, 52, 7.6); g.add(eye);
      }
      for (let b = 0; b < 3; b++) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), coalMat);
        btn.position.set(0, 38 - b * 7, 11 - b * 0.8); g.add(btn);
      }
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(8.6, 2.6, 8, 18),
        new THREE.MeshStandardMaterial({ color: scarfCols[idx % 4], roughness: 0.9 }));
      scarf.rotation.x = Math.PI / 2; scarf.position.y = 43; g.add(scarf);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(5, 15, 2), scarf.material);
      tail.position.set(7, 34, 6); tail.rotation.z = 0.18; g.add(tail);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 9, 14), coalMat);
      hat.position.y = 58; hat.rotation.z = 0.1; g.add(hat);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 1.6, 14), coalMat);
      brim.position.y = 54; brim.rotation.z = 0.1; g.add(brim);
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 26, 5),
          new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }));
        arm.position.set(side * 16, 38, 0); arm.rotation.z = side * 1.05; g.add(arm);
      }
      g.position.set(sp[0], h - 2, sp[1]);
      g.rotation.y = srand() * Math.PI * 2;
      g.scale.setScalar(s);
      seasonGroups.winter.add(g);
    });
  }
  for (const k in seasonGroups) { seasonGroups[k].visible = false; scene.add(seasonGroups[k]); }

  // ---- seasons: palette base; day cycle then drives the light ----
  const SEASONS = {
    spring: { grass: 0x8fc65a, meadow: 0xcfe89a, forest: 0x6cb573, alpine: 0xb5cf9a,
      field: 0xe8e0a0, snowY: 560, tint: [1.02, 1.05, 0.96], water: 0xdff2f8, waterEm: 0x1c2e38,
      pine: [0.35, 0.45, 0.34], broad: 'spring', willow: [0.24, 0.5, 0.48], peakTint: 0xffffff },
    summer: { grass: 0x6fae52, meadow: 0xb8dc7e, forest: 0x4f9a58, alpine: 0x9abd82,
      field: 0xdcc878, snowY: 600, tint: [1.0, 1.03, 0.94], water: 0xffffff, waterEm: 0x16283c,
      pine: [0.36, 0.46, 0.30], broad: [0.28, 0.55, 0.36], willow: [0.24, 0.5, 0.44], peakTint: 0xffffff },
    autumn: { grass: 0xb58b46, meadow: 0xe8cc88, forest: 0xb88948, alpine: 0xc4a878,
      field: 0xe0a84e, snowY: 520, tint: [1.08, 0.98, 0.82], water: 0xf2e4d4, waterEm: 0x2c2018,
      pine: [0.30, 0.4, 0.28], broad: 'autumn', willow: [0.13, 0.55, 0.42], peakTint: 0xf5e2cc },
    winter: { grass: 0xdce7f5, meadow: 0xf2f5f8, forest: 0xc8d4dc, alpine: 0xeef2f6,
      field: 0xe4eaf0, snowY: 60, tint: [0.96, 1.0, 1.08], water: 0xcfe4f2, waterEm: 0x1c2a3c,
      pine: [0.36, 0.3, 0.42], broad: [0.6, 0.08, 0.55], willow: [0.55, 0.1, 0.5], peakTint: 0xeef4ff },
  };
  let curSeason = 'summer';
  function setSeason(name) {
    if (!SEASONS[name]) name = 'summer';
    curSeason = name;
    const P = SEASONS[name];
    for (const k in seasonGroups) seasonGroups[k].visible = (k === name);
    // terrain vertex colours
    const cSand = new THREE.Color(0xf0d9a0), cGrass = new THREE.Color(P.grass),
      cMeadow = new THREE.Color(P.meadow), cForest = new THREE.Color(P.forest),
      cAlpine = new THREE.Color(P.alpine), cRock = new THREE.Color(0xb9c0cf),
      cSnow = new THREE.Color(0xffffff), cField = new THREE.Color(P.field);
    for (let i = 0; i < terrBase.length; i++) {
      const b = terrBase[i], x = b[0], z = b[1], h = b[2], patch = b[3], slope = b[4];
      if (h < 30) tmpC.copy(cSand).lerp(cGrass, SC.clamp((h - 18) / 22, 0, 1) * 0.55);
      else if (h < 120) {
        tmpC.copy(cGrass).lerp(cMeadow, SC.clamp((patch - 0.32) * 2.2, 0, 1));
        if (patch > 0.66 && slope < 0.22) {
          tmpC.lerp(cField, 0.75);
          tmpC.multiplyScalar(0.92 + 0.12 * Math.abs(Math.sin((x + z * 0.35) * 0.045)));
        }
      }
      else if (h < 300) tmpC.copy(cGrass).lerp(cForest, SC.clamp((h - 120) / 150, 0, 1) * (0.45 + patch * 0.55));
      else if (h < 470) tmpC.copy(cForest).lerp(cAlpine, SC.clamp((h - 300) / 170, 0, 1));
      else tmpC.copy(cAlpine).lerp(cSnow, SC.clamp((h - 470) / 150, 0, 1));
      if (slope > 0.62 && h > 90) tmpC.lerp(cRock, Math.min(0.6, (slope - 0.62) * 1.15));
      const jitter = 0.965 + SC.fbm(x * 0.006, z * 0.006, 2) * 0.07;
      colors[i * 3] = tmpC.r * jitter; colors[i * 3 + 1] = tmpC.g * jitter; colors[i * 3 + 2] = tmpC.b * jitter;
    }
    terrGeo.attributes.color.needsUpdate = true;
    terrUniforms.uSnowY.value = P.snowY;
    terrUniforms.uGroundTint.value.setRGB(P.tint[0], P.tint[1], P.tint[2]);
    terrUniforms.uSnowAmbient.value = name === 'winter' ? 1.14 : 1;
    terrUniforms.uSnowCover.value = name === 'winter' ? 1 : 0;
    // spring: trim displayed tree density by 10% (all parts share list order)
    for (const tm of treeMeshes) {
      tm.im.count = name === 'spring' ? Math.floor(tm.list.length * 0.90) : tm.list.length;
    }
    // tree canopies
    for (const cm of canopyMeshes) {
      if (!cm.im) continue;
      cm.list.forEach(function (t, i) {
        if (cm.kind === 'broad' && P.broad === 'spring') {
          if (t.tint > 0.62) col.setHSL(0.93 + t.tint * 0.04, 0.55, 0.72); // blossom trees
          else col.setHSL(0.29 + t.tint * 0.05, 0.52, 0.4 + t.tint * 0.14);
        } else if (cm.kind === 'broad' && P.broad === 'autumn') {
          col.setHSL(0.03 + t.tint * 0.1, 0.78, 0.4 + t.tint * 0.16); // gold/orange/red
        } else {
          const hsl = cm.kind === 'pine' ? P.pine : cm.kind === 'willow' ? P.willow : P.broad;
          col.setHSL(hsl[0] + (t.tint - 0.5) * 0.04, hsl[1], hsl[2] + (t.tint - 0.5) * 0.14);
        }
        cm.im.setColorAt(i, col);
      });
      if (cm.im.instanceColor) cm.im.instanceColor.needsUpdate = true;
    }
    seaMat.color.set(P.water); seaMat.emissive.set(P.waterEm);
    riverMat.color.set(P.water); riverMat.emissive.set(P.waterEm);
    if (seasonGroups.summer.userData.pondMat) seasonGroups.summer.userData.pondMat.color.set(P.water);
    peakMat.color.set(P.peakTint);
  }

  // ---- day cycle: keyframed sky/light/fog/cloud tint, smooth lerp ----
  // t: 0 dawn, 0.18 morning, 0.38 afternoon, 0.52 golden, 0.62 dusk,
  //    0.72 night, 0.9 late night, 1 = dawn again
  const DAY_KEYS = [
    { t: 0.00, top: 0x3a4a8d, mid: 0x9a6a9d, low: 0xffab6e, fog: 0xd99a7e, sun: 0xffb877, sunI: 1.7,
      hemiI: 0.75, ambI: 0.16, star: 0.15, moon: 0.25, cloud: 0xffd9c2, expo: 1.18, elev: 0.10 },
    { t: 0.18, top: 0x2e6fd8, mid: 0x7db8ec, low: 0xcfe8f8, fog: 0xbcd9ea, sun: 0xfff2d8, sunI: 3.0,
      hemiI: 1.15, ambI: 0.24, star: 0, moon: 0, cloud: 0xffffff, expo: 1.12, elev: 0.62 },
    { t: 0.38, top: 0x2a63c8, mid: 0x74aee8, low: 0xd8ecf6, fog: 0xc2dcea, sun: 0xfff6e0, sunI: 3.1,
      hemiI: 1.18, ambI: 0.24, star: 0, moon: 0, cloud: 0xffffff, expo: 1.12, elev: 0.78 },
    { t: 0.52, top: 0x35509e, mid: 0x9a7ab0, low: 0xffc078, fog: 0xe0aa82, sun: 0xffc98a, sunI: 2.6,
      hemiI: 1.0, ambI: 0.2, star: 0.05, moon: 0, cloud: 0xffe0c0, expo: 1.22, elev: 0.3 },
    { t: 0.62, top: 0x1c2456, mid: 0x6b4470, low: 0xf58c52, fog: 0xcf8a6e, sun: 0xff9e47, sunI: 1.9,
      hemiI: 0.8, ambI: 0.16, star: 0.45, moon: 0.35, cloud: 0xd8a8bc, expo: 0.90, elev: 0.07 },
    { t: 0.72, top: 0x060a24, mid: 0x141c42, low: 0x2c2a52, fog: 0x232946, sun: 0x8fa8d8, sunI: 0.55,
      hemiI: 0.42, ambI: 0.1, star: 1, moon: 1, cloud: 0x5a6488, expo: 1.1, elev: -0.3 },
    { t: 0.90, top: 0x05081e, mid: 0x101736, low: 0x232046, fog: 0x1e2340, sun: 0x8fa8d8, sunI: 0.5,
      hemiI: 0.4, ambI: 0.1, star: 1, moon: 1, cloud: 0x4e5878, expo: 1.1, elev: -0.45 },
    { t: 1.00, top: 0x3a4a8d, mid: 0x9a6a9d, low: 0xffab6e, fog: 0xd99a7e, sun: 0xffb877, sunI: 1.7,
      hemiI: 0.75, ambI: 0.16, star: 0.15, moon: 0.25, cloud: 0xffd9c2, expo: 1.18, elev: 0.10 },
  ];
  const _ca = new THREE.Color(), _cb = new THREE.Color(), _hsl = { h: 0, s: 0, l: 0 };
  function lerpCol(target, a, b, f) { _ca.set(a); _cb.set(b); target.copy(_ca).lerp(_cb, f); }
  function desaturate(color, amt) {
    if (amt <= 0) return;
    color.getHSL(_hsl);
    color.setHSL(_hsl.h, _hsl.s * (1 - 0.15 * amt), _hsl.l);
  }
  const sunOffset = new THREE.Vector3(3600, 1500, -2800);
  function applyDay(dayT) {
    const t = ((dayT % 1) + 1) % 1;
    let i = 0;
    while (i < DAY_KEYS.length - 2 && t > DAY_KEYS[i + 1].t) i++;
    const A = DAY_KEYS[i], B = DAY_KEYS[i + 1];
    const f = SC.clamp((t - A.t) / Math.max(0.0001, B.t - A.t), 0, 1);
    const sm = f * f * (3 - 2 * f);
    // autumn dusk only: calmer horizon + thinner clouds (screenshot review)
    let autumnDusk = curSeason === 'autumn' ? SC.clamp(1 - Math.abs(t - 0.62) / 0.12, 0, 1) : 0;
    autumnDusk = autumnDusk * autumnDusk * (3 - 2 * autumnDusk);
    const U = sky.material.uniforms;
    lerpCol(U.uTop.value, A.top, B.top, sm);
    lerpCol(U.uMid.value, A.mid, B.mid, sm);
    lerpCol(U.uLow.value, A.low, B.low, sm);
    lerpCol(U.uSunCol.value, A.sun, B.sun, sm);
    lerpCol(scene.fog.color, A.fog, B.fog, sm);
    desaturate(U.uLow.value, autumnDusk); // horizon saturation -15% at peak
    desaturate(scene.fog.color, autumnDusk);
    lerpCol(sun.color, A.sun, B.sun, sm);
    sun.intensity = A.sunI + (B.sunI - A.sunI) * sm;
    hemi.intensity = A.hemiI + (B.hemiI - A.hemiI) * sm;
    amb.intensity = A.ambI + (B.ambI - A.ambI) * sm;
    U.uStarAmt.value = A.star + (B.star - A.star) * sm;
    U.uMoonAmt.value = A.moon + (B.moon - A.moon) * sm;
    const elev = A.elev + (B.elev - A.elev) * sm;
    const az = -0.65 + t * Math.PI * 1.15; // sun sweeps across the sky
    const sunDir = new THREE.Vector3(Math.cos(az) * 0.85, Math.max(elev, -0.5), -0.55).normalize();
    U.uSunDir.value.copy(sunDir);
    U.uSunAmt.value = SC.clamp(elev * 3.2 + 0.55, 0, 1.15);
    U.uMoonDir.value.set(-sunDir.x * 0.7, Math.max(0.42, -elev + 0.5), -0.66).normalize();
    // directional light follows sun by day, moon by night (soft blue)
    const lightDir = elev > -0.08 ? sunDir : U.uMoonDir.value;
    sunOffset.set(lightDir.x * 4600, Math.max(620, lightDir.y * 4600), lightDir.z * 4600);
    // cloud tint syncs with time of day
    _ca.set(A.cloud); _cb.set(B.cloud); _ca.lerp(_cb, sm);
    _ca.multiplyScalar(1 + SC.clamp(elev, 0, 0.8) * 0.85); // day: wash pink to white
    desaturate(_ca, autumnDusk * 1.5); // cloud tint: reduce mauve cast a little more
    for (const cm of cloudMats) {
      cm.mat.color.copy(cm.base).multiply(_ca);
      cm.mat.opacity = SC.lerp(cm.op, cm.target, autumnDusk);
      const cs = 1 - (1 - cm.duskScale) * autumnDusk; // keep autumn-dusk cloud cover <= ~30%
      cm.spr.scale.set(cm.sx * cs, cm.sy * cs, 1);
    }
    // lamps/windows glow stronger at night
    const night = SC.clamp(U.uStarAmt.value, 0, 1);
    lampMat.color.set(0xffe9a3).multiplyScalar(0.75 + night * 0.85);
    windowMat.color.setScalar(0.82 + night * 0.55);
    return { exposure: A.expo + (B.expo - A.expo) * sm, night };
  }
  setSeason('summer');

  return { scene, sun, sky, sea, river, clouds, waterTex, waterNorm, riverNorm,
    setSeason, applyDay, sunOffset, fallingLeaves,
    getSeason: function () { return curSeason; } };

};

// Procedural canvas textures (offline, tiny).
SC.makeWaterTexture = function () {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  const r = SC.rng(4242);
  for (let i = 0; i < 240; i++) {
    const x = r() * 256, y = r() * 256, w = 14 + r() * 42;
    g.strokeStyle = r() > 0.5 ? 'rgba(190,230,255,.55)' : 'rgba(20,70,120,.35)';
    g.lineWidth = 1.6 + r() * 2;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 4, x + w, y); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(26, 26);
  return tex;
};
SC.makeAsphaltTexture = function () {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  const r = SC.rng(777);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(210,220,235,.35)' : 'rgba(10,12,18,.4)';
    g.fillRect(r() * 256, r() * 256, 2, 2);
  }
  for (let i = 0; i < 7; i++) { // repair patches + seams
    g.fillStyle = 'rgba(28,32,42,.30)';
    g.fillRect(r() * 200, r() * 256, 34 + r() * 56, 20 + r() * 40);
  }
  g.strokeStyle = 'rgba(16,18,26,.55)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  for (const tx of [86, 170]) { // tyre polish bands
    const gr = g.createLinearGradient(tx - 22, 0, tx + 22, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(8,10,16,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(tx - 22, 0, 44, 256);
  }
  for (let i = 0; i < 26; i++) { // cracks
    let x = r() * 256, y = r() * 256;
    g.strokeStyle = 'rgba(12,14,20,.5)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 18);
  return tex;
};

// ---- procedural canvas textures: near-white detail multiplied by colour ----
SC._texCache = {};
SC.canvasTex = function (size, seed, draw, rx, ry) {
  const key = seed + '_' + size + '_' + (rx || 1) + '_' + (ry || rx || 1);
  if (SC._texCache[key]) return SC._texCache[key];
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size, SC.rng(seed));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx || 1, ry || rx || 1);
  tex.anisotropy = 8;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  SC._texCache[key] = tex;
  return tex;
};
SC.makeGroundTexture = function () {
  return SC.canvasTex(512, 1101, function (g, S, r) {
    g.fillStyle = '#f4f6ee'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 46; i++) { // soft meadow patches, low contrast
      const x = r() * S, y = r() * S, rad = 26 + r() * 78;
      const gr = g.createRadialGradient(x, y, 2, x, y, rad);
      const tone = r() > 0.5 ? 'rgba(190,214,150,.30)' : 'rgba(120,150,96,.26)';
      gr.addColorStop(0, tone); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
    for (let i = 0; i < 2600; i++) { // short grass strokes with direction
      const x = r() * S, y = r() * S, len = 4 + r() * 8, a = -Math.PI / 2 + (r() - 0.5) * 0.9;
      g.strokeStyle = r() > 0.45 ? 'rgba(96,138,74,.42)' : 'rgba(214,232,170,.5)';
      g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    for (let i = 0; i < 130; i++) { // tiny warm flecks / dry earth
      g.fillStyle = r() > 0.6 ? 'rgba(196,164,104,.35)' : 'rgba(255,246,200,.4)';
      g.beginPath(); g.arc(r() * S, r() * S, 1 + r() * 2.6, 0, 7); g.fill();
    }
  }, 72, 72);
};
SC.makeWaterNormalTexture = function () {
  return SC.canvasTex(256, 2202, function (g, S, r) {
    g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 210; i++) { // directional wavelets as normal-ish RGB
      const x = r() * S, y = r() * S, w = 18 + r() * 54;
      g.strokeStyle = r() > 0.5 ? 'rgba(168,110,255,.75)' : 'rgba(92,150,255,.75)';
      g.lineWidth = 2 + r() * 3.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + w / 2, y - 5 - r() * 6, x + w, y); g.stroke();
      g.strokeStyle = 'rgba(128,190,255,.5)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x, y + 4);
      g.quadraticCurveTo(x + w / 2, y - 1, x + w, y + 4); g.stroke();
    }
  }, 34, 34);
};
SC.makeWallTexture = function () {
  return SC.canvasTex(256, 3303, function (g, S, r) {
    g.fillStyle = '#f7f2e8'; g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 32) { // plaster boards / panel seams
      g.fillStyle = 'rgba(150,124,96,.20)'; g.fillRect(x, 0, 2, S);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 2, 0, 3, S);
    }
    g.fillStyle = 'rgba(140,110,82,.28)'; g.fillRect(0, S - 26, S, 26); // stone base
    for (let i = 0; i < 420; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(170,148,118,.20)' : 'rgba(255,255,255,.28)';
      g.fillRect(r() * S, r() * S, 3, 2);
    }
    g.strokeStyle = 'rgba(122,92,64,.5)'; g.lineWidth = 5; g.strokeRect(3, 3, S - 6, S - 6);
  }, 1, 1);
};
SC.makeRoofTexture = function () {
  return SC.canvasTex(256, 4404, function (g, S, r) {
    g.fillStyle = '#e9ddd6'; g.fillRect(0, 0, S, S);
    const rowH = 32, tileW = 32;
    for (let y = 0, row = 0; y < S; y += rowH, row++) {
      for (let x = -tileW; x < S + tileW; x += tileW) {
        const ox = x + (row % 2) * tileW / 2;
        const shade = 0.82 + r() * 0.3;
        g.fillStyle = 'rgb(' + Math.round(238 * shade) + ',' + Math.round(224 * shade) + ',' + Math.round(214 * shade) + ')';
        g.beginPath(); g.arc(ox + tileW / 2, y + rowH, tileW / 2, Math.PI, 0); g.fill();
        g.strokeStyle = 'rgba(96,52,40,.55)'; g.lineWidth = 2.4;
        g.beginPath(); g.arc(ox + tileW / 2, y + rowH, tileW / 2 - 1, Math.PI, 0); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.6;
        g.beginPath(); g.arc(ox + tileW / 2, y + rowH - 3, tileW / 2 - 5, Math.PI * 1.15, Math.PI * 1.7); g.stroke();
      }
      g.fillStyle = 'rgba(80,42,32,.4)'; g.fillRect(0, y + rowH - 3, S, 3);
    }
  }, 3, 2);
};
SC.makePineTexture = function () {
  return SC.canvasTex(256, 5505, function (g, S, r) {
    g.fillStyle = '#eef3e6'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1500; i++) { // needle strokes drooping down-out
      const x = r() * S, y = r() * S, len = 7 + r() * 13;
      g.strokeStyle = r() > 0.42 ? 'rgba(38,84,48,.55)' : 'rgba(168,208,140,.55)';
      g.lineWidth = 1.7;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 7, y + len); g.stroke();
    }
  }, 3, 2);
};
SC.makeRockTexture = function () {
  return SC.canvasTex(256, 6606, function (g, S, r) {
    g.fillStyle = '#e8eaf0'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 22 + r() * 18) { // strata bands
      g.fillStyle = r() > 0.5 ? 'rgba(104,112,140,.30)' : 'rgba(255,255,255,.32)';
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= S; x += 32) g.lineTo(x, y + (r() - 0.5) * 9);
      g.lineTo(S, y + 13); g.lineTo(0, y + 13); g.fill();
    }
    for (let i = 0; i < 60; i++) { // cracks
      let x = r() * S, y = r() * S;
      g.strokeStyle = 'rgba(70,76,102,.28)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 26; y += 10 + r() * 18; g.lineTo(x, y); }
      g.stroke();
    }
  }, 4, 3);
};
SC.makeCloudTexture = function () {
  return SC.canvasTex(256, 7707, function (g, S, r) {
    g.fillStyle = '#fff6ec'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 38; i++) {
      const x = r() * S, y = r() * S, rad = 22 + r() * 58;
      const gr = g.createRadialGradient(x, y, 2, x, y, rad);
      gr.addColorStop(0, r() > 0.5 ? 'rgba(255,255,255,.75)' : 'rgba(244,190,164,.55)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
  }, 2, 1);
};
SC.makeWindowTexture = function () {
  return SC.alphaTex(256, 9901, function (g, S, r) {
    g.clearRect(0, 0, S, S);
    for (let k = 0; k < 3; k++) {
      const x = 22 + k * 78, y = k % 2 ? 66 : 96;
      g.fillStyle = 'rgba(70,44,28,.95)'; g.fillRect(x - 5, y - 5, 54, 74);
      const gr = g.createLinearGradient(x, y, x, y + 64);
      gr.addColorStop(0, '#fff3c0'); gr.addColorStop(1, '#ffb85e');
      g.fillStyle = gr; g.fillRect(x, y, 44, 64);
      g.fillStyle = 'rgba(90,54,30,.9)';
      g.fillRect(x + 20, y, 4, 64); g.fillRect(x, y + 30, 44, 4);
    }
  });
};
SC.makeLanternTexture = function () {
  return SC.canvasTex(128, 8808, function (g, S, r) {
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, '#ffe9b0'); gr.addColorStop(0.5, '#fff6d8'); gr.addColorStop(1, '#ffd98a');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    for (let x = 0; x <= S; x += 16) { // paper ribs
      g.strokeStyle = 'rgba(196,110,44,.55)'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 5, S / 2, x, S); g.stroke();
    }
    g.fillStyle = 'rgba(178,64,44,.75)';
    g.beginPath(); g.arc(S / 2, S / 2, 13, 0, 7); g.fill(); // red seal stamp
    g.fillStyle = 'rgba(255,240,200,.9)'; g.font = 'bold 15px Georgia';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('邮', S / 2, S / 2 + 1);
  }, 2, 1);
};


// ---- alpha textures: leaf clusters, needles, willow strands, cloud mist ----
SC.alphaTex = function (size, seed, draw) {
  const key = 'a' + seed + '_' + size;
  if (SC._texCache[key]) return SC._texCache[key];
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size, SC.rng(seed));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  SC._texCache[key] = tex;
  return tex;
};
SC.makeLeafTexture = function () {
  const t = SC.alphaTex(256, 6101, function (g, S, r) {
    g.clearRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) { // leaf-cluster dabs, denser in the middle
      const x = S / 2 + (r() + r() - 1) * S * 0.52, y = S / 2 + (r() + r() - 1) * S * 0.52;
      const rad = 4 + r() * 11, warm = r();
      g.fillStyle = warm > 0.82 ? 'rgba(214,196,110,.95)'
        : 'rgba(' + Math.round(70 + r() * 70) + ',' + Math.round(130 + r() * 80) + ',' + Math.round(52 + r() * 40) + ',.96)';
      g.beginPath(); g.ellipse(x, y, rad, rad * 0.72, r() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 260; i++) { // sunlit leaf tips
      g.fillStyle = 'rgba(226,242,170,.9)';
      g.beginPath(); g.ellipse(r() * S, r() * S * 0.75, 2.6, 1.7, r() * 3, 0, 7); g.fill();
    }
  });
  t.repeat.set(2.4, 2.4);
  return t;
};
SC.makeNeedleTexture = function () {
  const t = SC.alphaTex(256, 6202, function (g, S, r) {
    g.clearRect(0, 0, S, S);
    for (let i = 0; i < 240; i++) { // drooping branch fans
      const x = r() * S, y = r() * S * 0.72, len = 30 + r() * 52;
      for (let k = -4; k <= 4; k++) {
        g.strokeStyle = 'rgba(' + Math.round(34 + r() * 40) + ',' + Math.round(96 + r() * 62) + ',' + Math.round(44 + r() * 30) + ',.95)';
        g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(x, y);
        g.quadraticCurveTo(x + k * 5, y + len * 0.55, x + k * 9, y + len); g.stroke();
      }
    }
  });
  t.repeat.set(3, 1.4);
  return t;
};
SC.makeWillowTexture = function () {
  const t = SC.alphaTex(256, 6303, function (g, S, r) {
    g.clearRect(0, 0, S, S);
    for (let i = 0; i < 340; i++) { // long hanging strands with leaf beads
      const x = r() * S, sway = (r() - 0.5) * 26, len = S * (0.55 + r() * 0.45);
      g.strokeStyle = 'rgba(' + Math.round(96 + r() * 60) + ',' + Math.round(148 + r() * 60) + ',' + Math.round(66 + r() * 34) + ',.92)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, 0);
      g.quadraticCurveTo(x + sway * 0.4, len * 0.55, x + sway, len); g.stroke();
      for (let k = 0; k < 7; k++) {
        const f = k / 7;
        g.fillStyle = 'rgba(196,226,140,.9)';
        g.beginPath();
        g.ellipse(x + sway * f * f + (r() - 0.5) * 5, len * f, 3.2, 5, 0.4, 0, 7); g.fill();
      }
    }
  });
  t.repeat.set(4, 1);
  return t;
};
SC.makeBarkTexture = function () {
  return SC.canvasTex(128, 6404, function (g, S, r) {
    g.fillStyle = '#cbb49c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) {
      const x = r() * S;
      g.strokeStyle = r() > 0.5 ? 'rgba(90,62,38,.55)' : 'rgba(240,226,204,.5)';
      g.lineWidth = 1.6 + r() * 2.6;
      g.beginPath(); g.moveTo(x, 0);
      g.quadraticCurveTo(x + (r() - 0.5) * 12, S / 2, x + (r() - 0.5) * 8, S); g.stroke();
    }
  }, 1, 2);
};
// One volumetric cumulus puff: domed silhouette, warm lit crown,
// mauve mid-tones, purple-grey shadow belly, eroded vapour edges.
SC.makeCloudSprite = function (seed) {
  const key = 'cloud' + seed;
  if (SC._texCache[key]) return SC._texCache[key];
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = SC.rng(seed);
  g.clearRect(0, 0, S, S);
  // silhouette blobs: clustered domes, flatter base
  const blobs = [];
  const domes = 5 + Math.floor(r() * 3);
  for (let i = 0; i < domes; i++) {
    const f = domes === 1 ? 0.5 : i / (domes - 1);
    blobs.push({
      x: S * (0.2 + f * 0.6) + (r() - 0.5) * S * 0.08,
      y: S * (0.56 - Math.sin(f * Math.PI) * 0.17) + (r() - 0.5) * S * 0.05,
      rad: S * (0.15 + Math.sin(f * Math.PI) * 0.11) * (0.85 + r() * 0.35),
    });
  }
  const paint = function (dy, style, shrink) {
    for (const b of blobs) {
      const rad = b.rad * shrink;
      const gr = g.createRadialGradient(b.x - rad * 0.22, b.y + dy - rad * 0.34, 1, b.x, b.y + dy, rad);
      gr.addColorStop(0, style[0]); gr.addColorStop(0.62, style[1]); gr.addColorStop(1, style[2]);
      g.fillStyle = gr;
      g.beginPath(); g.arc(b.x, b.y + dy, rad, 0, 7); g.fill();
    }
  };
  // shadow belly first (offset down), then body, then lit crown (offset up-left)
  paint(S * 0.055, ['rgba(126,102,158,.50)', 'rgba(116,94,150,.30)', 'rgba(110,90,145,0)'], 1.0);
  paint(0, ['rgba(238,196,196,.55)', 'rgba(222,168,182,.34)', 'rgba(215,160,180,0)'], 0.96);
  paint(-S * 0.045, ['rgba(255,238,214,.62)', 'rgba(255,214,190,.30)', 'rgba(255,205,180,0)'], 0.82);
  // small bright cauliflower detail on the crown
  for (let i = 0; i < 70; i++) {
    const b = blobs[Math.floor(r() * blobs.length)];
    const x = b.x + (r() + r() - 1) * b.rad * 0.75;
    const y = b.y - b.rad * (0.25 + r() * 0.55);
    const rad = 10 + r() * 34;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    gr.addColorStop(0, 'rgba(255,244,226,.30)'); gr.addColorStop(1, 'rgba(255,230,205,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  // darker crevices low in the body for depth
  for (let i = 0; i < 46; i++) {
    const b = blobs[Math.floor(r() * blobs.length)];
    const x = b.x + (r() + r() - 1) * b.rad * 0.8;
    const y = b.y + b.rad * (0.1 + r() * 0.5);
    const rad = 12 + r() * 40;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    gr.addColorStop(0, 'rgba(96,76,132,.20)'); gr.addColorStop(1, 'rgba(96,76,132,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  // vertical dusk gradient baked in: warm top -> mauve -> purple-grey base
  g.globalCompositeOperation = 'source-atop';
  const vg = g.createLinearGradient(0, S * 0.18, 0, S * 0.82);
  vg.addColorStop(0, 'rgba(255,205,170,.34)');
  vg.addColorStop(0.45, 'rgba(240,175,190,.10)');
  vg.addColorStop(1, 'rgba(92,74,140,.42)');
  g.fillStyle = vg; g.fillRect(0, 0, S, S);
  // erode edges with destination-out wisps so it reads as vapour, not cotton
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 130; i++) {
    const x = r() * S, y = S * (0.16 + r() * 0.7), rad = 8 + r() * 44;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    gr.addColorStop(0, 'rgba(0,0,0,' + (0.04 + r() * 0.11) + ')');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  // feather all four borders so no sprite rectangle edge can show
  const fade = function (x0, y0, x1, y1) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  };
  fade(0, 0, S * 0.2, 0); fade(S, 0, S * 0.8, 0);
  fade(0, 0, 0, S * 0.26); fade(0, S, 0, S * 0.74);
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  SC._texCache[key] = tex;
  return tex;
};
// Wispy cirrus: long horizontal streaks with fibrous detail.
SC.makeCirrusTexture = function () {
  const key = 'cirrus';
  if (SC._texCache[key]) return SC._texCache[key];
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = SC.rng(9606);
  for (let i = 0; i < 90; i++) {
    const y = H * (0.5 + (r() + r() - 1) * 0.3);
    const x = r() * W, len = 160 + r() * 520, hgt = 5 + r() * 17;
    const gr = g.createRadialGradient(x, y, 1, x, y, len / 2);
    gr.addColorStop(0, 'rgba(255,224,214,' + (0.05 + r() * 0.1) + ')');
    gr.addColorStop(1, 'rgba(255,210,205,0)');
    g.fillStyle = gr;
    g.save(); g.translate(x, y); g.scale(1, hgt / (len / 2)); g.translate(-x, -y);
    g.beginPath(); g.arc(x, y, len / 2, 0, 7); g.fill(); g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  SC._texCache[key] = tex;
  return tex;
};
SC.makeMistTexture = function () {
  const key = 'mist';
  if (SC._texCache[key]) return SC._texCache[key];
  const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = SC.rng(9505);
  for (let i = 0; i < 160; i++) {
    const x = r() * W, y = H * (0.5 + (r() + r() - 1) * 0.34), rad = 26 + r() * 90;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    gr.addColorStop(0, 'rgba(255,238,224,.13)');
    gr.addColorStop(1, 'rgba(255,230,214,0)');
    g.fillStyle = gr;
    g.save(); g.translate(x, y); g.scale(1, 0.32); g.translate(-x, -y);
    g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  SC._texCache[key] = tex;
  return tex;
};

// Ring routes per mission: [x, y, z] waypoints over river / town / peaks.
SC.ringRoute = function (mission) {
  const routes = [
    [[-420, 320, -1500], [-980, 380, -2600], [260, 430, -3300], [1250, 510, -2400], [760, 330, -1100]],
    [[-560, 300, -1300], [-1150, 360, -2300], [-420, 460, -3200], [720, 580, -3500],
     [1680, 640, -2600], [1420, 580, -1300], [620, 320, -520]],
    [[-520, 340, -1400], [-1300, 480, -2500], [-300, 640, -3400], [1050, 820, -3100],
     [2050, 980, -1900], [2250, 860, -450], [1450, 560, 650], [640, 380, -260]],
  ];
  return routes[mission];
};
SC.buildRings = function (mission) {
  const group = new THREE.Group();
  const rings = [];
  const route = SC.ringRoute(mission);
  route.forEach(function (p, idx) {
    const holder = new THREE.Group();
    holder.position.set(p[0], p[1], p[2]);
    const prev = route[idx - 1] || [0, 150, 1150];
    holder.lookAt(prev[0], prev[1], prev[2]); // face the incoming pilot
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(SC.WORLD.ringRadius, 7, 12, 42),
      new THREE.MeshStandardMaterial({
        color: 0xffad55, emissive: 0xff9a2e, emissiveIntensity: 2.2,
        roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.96,
      }));
    holder.add(torus);
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(SC.WORLD.ringRadius - 13, 2.4, 8, 42),
      new THREE.MeshBasicMaterial({ color: 0xffe9a3, transparent: true, opacity: 0.75 }));
    holder.add(inner);
    const lanterns = [];
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(11, 12, 10),
        new THREE.MeshStandardMaterial({
          color: 0xffd98a, emissive: 0xffa83e, emissiveIntensity: 2.1, roughness: 0.5,
          map: SC.makeLanternTexture(), emissiveMap: SC.makeLanternTexture(),
        }));
      lamp.scale.y = 1.18;
      lamp.position.set(Math.cos(a) * SC.WORLD.ringRadius, Math.sin(a) * SC.WORLD.ringRadius, 0);
      holder.add(lamp);
      lanterns.push(lamp);
    }
    group.add(holder);
    rings.push({ id: idx, x: p[0], y: p[1], z: p[2], done: false, holder, torus, inner, lanterns });
  });
  return { group, rings };
};
