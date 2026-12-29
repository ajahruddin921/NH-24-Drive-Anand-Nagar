import * as THREE from 'three';

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeTrafficBox(w, h, d, color, roughness = 0.65, metalness = 0.2) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  );
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function addLamps(group, w, yFront, zFront, yRear, zRear, headMat, tailMat) {
  for (const sx of [-w * 0.36, w * 0.36]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), headMat);
    hl.position.set(sx, yFront, zFront);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.08), tailMat);
    tl.position.set(sx, yRear, zRear);
    group.add(hl, tl);
  }
}

function buildWheels(group, offsets, r = 0.34, w = 0.22) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9 });
  const geo = new THREE.CylinderGeometry(r, r, w, 12);
  geo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const [x, y, z] of offsets) {
    const wm = new THREE.Mesh(geo, mat);
    wm.position.set(x, y, z);
    group.add(wm);
    wheels.push(wm);
  }
  return wheels;
}

function buildAiVehicle(type, rng, headMat, tailMat) {
  const g = new THREE.Group();
  const darkGlass = new THREE.MeshStandardMaterial({ color: 0x18222f, roughness: 0.15, metalness: 0.4 });
  let radius = 2.1;
  let wheels = [];

  if (type === 'truck') {
    const cabColors = [0xd48c28, 0xc75c24, 0x2b6e52];
    const tarpColors = [0x3d5c45, 0x3b4e6e, 0x7c4832];
    const cabCol = cabColors[Math.floor(rng() * cabColors.length)];
    const tarpCol = tarpColors[Math.floor(rng() * tarpColors.length)];
    const cab = makeTrafficBox(2.25, 2.1, 2.0, cabCol, 0.58, 0.22);
    cab.position.set(0, 1.48, -2.55);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.68, 0.08), darkGlass);
    windshield.position.set(0, 1.9, -3.54);
    const cargo = makeTrafficBox(2.38, 2.35, 5.2, tarpCol, 0.88, 0.04);
    cargo.position.set(0, 1.75, 1.1);
    const stripe = makeTrafficBox(2.42, 0.3, 5.24, 0xe8b931, 0.7, 0.05);
    stripe.position.set(0, 0.82, 1.1);
    const chassis = makeTrafficBox(2.1, 0.45, 7.0, 0x202226, 0.9, 0.1);
    chassis.position.set(0, 0.6, -0.1);
    g.add(cab, windshield, cargo, stripe, chassis);
    addLamps(g, 2.1, 0.85, -3.58, 0.78, 3.74, headMat, tailMat);
    wheels = buildWheels(g, [[-1.08, 0.48, -2.5], [1.08, 0.48, -2.5], [-1.08, 0.48, 1.7], [1.08, 0.48, 1.7]], 0.48, 0.3);
    radius = 3.6;
  } else if (type === 'bus') {
    const body = makeTrafficBox(2.45, 2.45, 8.2, 0xd9d2c0, 0.55, 0.15);
    body.position.set(0, 1.72, 0);
    const livery = makeTrafficBox(2.49, 0.48, 8.24, rng() > 0.5 ? 0x8f2d26 : 0x26547c, 0.5, 0.15);
    livery.position.set(0, 1.05, 0);
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.72, 7.6), darkGlass);
    winBand.position.set(0, 2.08, 0);
    g.add(body, livery, winBand);
    addLamps(g, 2.2, 0.85, -4.14, 0.85, 4.14, headMat, tailMat);
    wheels = buildWheels(g, [[-1.16, 0.48, -2.7], [1.16, 0.48, -2.7], [-1.16, 0.48, 2.5], [1.16, 0.48, 2.5]], 0.48, 0.28);
    radius = 4.2;
  } else if (type === 'auto') {
    const lower = makeTrafficBox(1.32, 0.62, 2.5, 0x1e6b3a, 0.58, 0.18);
    lower.position.set(0, 0.55, 0);
    const canopy = makeTrafficBox(1.28, 0.82, 1.95, 0xd9a82b, 0.72, 0.08);
    canopy.position.set(0, 1.24, 0.22);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.45, 0.08), darkGlass);
    shield.position.set(0, 1.15, -0.78);
    g.add(lower, canopy, shield);
    addLamps(g, 0.9, 0.56, -1.27, 0.56, 1.27, headMat, tailMat);
    wheels = buildWheels(g, [[0, 0.26, -1.0], [-0.62, 0.26, 0.85], [0.62, 0.26, 0.85]], 0.26, 0.16);
    radius = 1.5;
  } else if (type === 'bike') {
    const frame = makeTrafficBox(0.28, 0.56, 1.78, rng() > 0.5 ? 0x1e2228 : 0x7c2020, 0.45, 0.5);
    frame.position.set(0, 0.58, 0);
    const riderTorso = makeTrafficBox(0.42, 0.68, 0.34, rng() > 0.5 ? 0x3b5978 : 0x6b4e38, 0.88, 0.0);
    riderTorso.position.set(0, 1.18, 0.05);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.3, metalness: 0.4 })
    );
    helmet.position.set(0, 1.66, 0.02);
    g.add(frame, riderTorso, helmet);
    addLamps(g, 0.3, 0.86, -0.92, 0.72, 0.92, headMat, tailMat);
    wheels = buildWheels(g, [[0, 0.31, -0.68], [0, 0.31, 0.68]], 0.31, 0.12);
    radius = 1.1;
  } else {
    // Sedan or Hatchback (realistic white / silver / cream / muted maroon)
    const isHatch = type === 'hatchback';
    const colors = [0xd8dad6, 0xa8aeb5, 0xc7c0b0, 0x6e3131, 0x3f4c59];
    const col = colors[Math.floor(rng() * colors.length)];
    const len = isHatch ? 3.8 : 4.4;
    const base = makeTrafficBox(1.76, 0.58, len, col, 0.34, 0.42);
    base.position.set(0, 0.58, 0);
    const cabin = makeTrafficBox(1.58, 0.52, isHatch ? 2.15 : 2.05, col, 0.34, 0.42);
    cabin.position.set(0, 1.1, isHatch ? 0.25 : 0.1);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.38, isHatch ? 1.98 : 1.85), darkGlass);
    glass.position.set(0, 1.12, isHatch ? 0.24 : 0.1);
    g.add(base, cabin, glass);
    addLamps(g, 1.64, 0.62, -len / 2 - 0.02, 0.66, len / 2 + 0.02, headMat, tailMat);
    wheels = buildWheels(g, [[-0.84, 0.32, -len * 0.31], [0.84, 0.32, -len * 0.31], [-0.84, 0.32, len * 0.31], [0.84, 0.32, len * 0.31]], 0.32, 0.22);
    radius = len * 0.52;
  }

  return { group: g, wheels, radius };
}

function buildPedestrian(rng) {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d6347, roughness: 0.85 });
  const shirtColors = [0xc9c2b2, 0x4c6882, 0x8f503c, 0x56704e, 0xa8823c, 0x6c4c6e];
  const pantColors = [0x2b303a, 0x4e4234, 0x3b424d];
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColors[Math.floor(rng() * shirtColors.length)], roughness: 0.92 });
  const pantMat = new THREE.MeshStandardMaterial({ color: pantColors[Math.floor(rng() * pantColors.length)], roughness: 0.95 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.24), shirtMat);
  torso.position.set(0, 1.16, 0);
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 8), skinMat);
  head.position.set(0, 1.62, 0);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.18), pantMat);
  legL.position.set(-0.1, 0.44, 0);
  const legR = legL.clone();
  legR.position.x = 0.1;

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.54, 0.14), shirtMat);
  armL.position.set(-0.28, 1.12, 0);
  const armR = armL.clone();
  armR.position.x = 0.28;

  g.add(torso, head, legL, legR, armL, armR);
  return { group: g, legL, legR, armL, armR };
}

function samplePath(path, s) {
  const pts = path.pts;
  const rights = path.rights;
  const totalLen = path.totalLen;
  const clamped = ((s % totalLen) + totalLen) % totalLen;

  let lo = 0, hi = path.cumLen.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (path.cumLen[mid] <= clamped) lo = mid;
    else hi = mid;
  }

  const segLen = Math.max(0.001, path.cumLen[hi] - path.cumLen[lo]);
  const t = (clamped - path.cumLen[lo]) / segLen;
  const a = pts[lo], b = pts[hi];
  const r = rights[lo] || { x: 1, z: 0 };

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    rx: r.x,
    rz: r.z,
    yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)),
  };
}

export function createTrafficSystem(scene, mapApi) {
  const rng = seededRand(5324);
  const root = new THREE.Group();
  root.name = 'TrafficAndPedestrians';
  scene.add(root);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    emissive: new THREE.Color(0xffe8a3),
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x8f1818,
    emissive: new THREE.Color(0xff2424),
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });

  // Prepare paths with cumulative arc length (NH24, NH730, SH1)
  const paths = mapApi.trafficPaths
    .filter((tp) => tp.pts.length >= 4 && (tp.highway === 'trunk' || tp.highway === 'primary'))
    .map((tp) => {
      const cumLen = [0];
      for (let i = 1; i < tp.pts.length; i++) {
        cumLen.push(cumLen[i - 1] + Math.hypot(tp.pts[i].x - tp.pts[i - 1].x, tp.pts[i].z - tp.pts[i - 1].z));
      }
      return { ...tp, cumLen, totalLen: cumLen[cumLen.length - 1] };
    })
    .filter((p) => p.totalLen > 120);

  // Spawn 18 diverse AI Indian highway vehicles (trucks, buses, sedans, hatchbacks, autos, bikes)
  const types = [
    'truck', 'bus', 'sedan', 'hatchback', 'auto', 'bike',
    'truck', 'sedan', 'hatchback', 'auto', 'bike', 'sedan',
    'truck', 'bus', 'hatchback', 'bike', 'auto', 'sedan',
  ];

  const aiCars = [];
  for (let i = 0; i < types.length; i++) {
    if (!paths.length) break;
    const type = types[i];
    const path = paths[i % paths.length];
    const { group, wheels, radius } = buildAiVehicle(type, rng, headMat, tailMat);
    root.add(group);

    // Indian left-hand lane offset
    const laneOff = path.oneway ? (i % 2 === 0 ? -2.2 : 2.2) : -path.width * 0.26;
    const baseSpeedKmh =
      type === 'truck' ? 34 + rng() * 10
        : type === 'auto' ? 30 + rng() * 8
          : type === 'bus' ? 42 + rng() * 10
            : type === 'bike' ? 40 + rng() * 14
              : 46 + rng() * 14;

    // Place several near the spawn/NH-24 corridor so traffic is immediately visible!
    let s = (path.totalLen * ((i * 0.37 + 0.12) % 0.92));
    if (path.id === 'way/61215427') {
      s = Math.max(80, path.totalLen - 280 - (i % 4) * 95);
    }

    aiCars.push({
      type,
      path,
      s,
      dir: 1,
      laneOff,
      baseSpeed: baseSpeedKmh / 3.6,
      speed: baseSpeedKmh / 3.6,
      group,
      wheels,
      radius,
      x: 0, y: 0, z: 0, yaw: 0,
      spin: 0,
    });
  }

  // Spawn 26 animated pedestrians along Anand Nagar market shops, crossings & bus stops
  const peds = [];
  const anchors = mapApi.pedestrianAnchors || [];
  for (let i = 0; i < 26; i++) {
    const base = anchors[i % Math.max(1, anchors.length)] || { x: 1320, z: 245 };
    const built = buildPedestrian(rng);
    root.add(built.group);
    const angle = rng() * Math.PI * 2;
    const dist = 3 + rng() * 18;
    const sx = base.x + Math.cos(angle) * dist;
    const sz = base.z + Math.sin(angle) * dist;
    peds.push({
      ...built,
      ox: sx,
      oz: sz,
      walkDirX: Math.cos(angle + Math.PI / 2),
      walkDirZ: Math.sin(angle + Math.PI / 2),
      range: 5 + rng() * 10,
      speed: 0.9 + rng() * 0.55,
      phase: rng() * Math.PI * 2,
    });
  }

  function update(dt, playerPos) {
    // AI vehicles with safe following distance
    for (let i = 0; i < aiCars.length; i++) {
      const v = aiCars[i];
      let targetSpeed = v.baseSpeed;

      // Safe spacing from other AI cars on same path
      for (let j = 0; j < aiCars.length; j++) {
        if (i === j || aiCars[j].path !== v.path) continue;
        const ds = aiCars[j].s - v.s;
        if (ds > 0 && ds < 22 && Math.abs(aiCars[j].laneOff - v.laneOff) < 2.2) {
          targetSpeed = Math.min(targetSpeed, aiCars[j].speed * 0.85);
        }
      }

      // Yield slightly if player's car sits right in front
      if (playerPos) {
        const dx = playerPos.x - v.x;
        const dz = playerPos.z - v.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 18 && Math.abs(playerPos.y - v.y) < 2.0) {
          const fwdX = -Math.sin(v.yaw), fwdZ = -Math.cos(v.yaw);
          const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, dist);
          if (dot > 0.72) targetSpeed = 0;
        }
      }

      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * 3.5);
      v.s = (v.s + v.speed * dt) % v.path.totalLen;

      const pose = samplePath(v.path, v.s);
      v.x = pose.x + pose.rx * v.laneOff;
      v.y = pose.y;
      v.z = pose.z + pose.rz * v.laneOff;
      v.yaw = pose.yaw;

      v.group.position.set(v.x, v.y, v.z);
      v.group.rotation.set(0, v.yaw, 0);

      v.spin -= (v.speed / 0.36) * dt;
      for (const w of v.wheels) w.rotation.x = v.spin;
    }

    // Animated pedestrians walking back & forth cleanly along roadsides
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      p.phase += dt * p.speed;
      const offset = Math.sin(p.phase * 0.35) * p.range;
      const movingSign = Math.cos(p.phase * 0.35) >= 0 ? 1 : -1;
      p.group.position.set(p.ox + p.walkDirX * offset, 0.05, p.oz + p.walkDirZ * offset);
      p.group.rotation.y = Math.atan2(p.walkDirX * movingSign, p.walkDirZ * movingSign);

      const swing = Math.sin(p.phase * 5.2) * 0.42;
      p.legL.rotation.x = swing;
      p.legR.rotation.x = -swing;
      p.armL.rotation.x = -swing * 0.75;
      p.armR.rotation.x = swing * 0.75;
    }
  }

  function resolvePlayerCollision(px, pz, py, playerRadius = 1.7) {
    let outX = px, outZ = pz, hit = false;
    for (let i = 0; i < aiCars.length; i++) {
      const v = aiCars[i];
      if (Math.abs(py - v.y) > 2.2) continue;
      const dx = outX - v.x;
      const dz = outZ - v.z;
      const minDist = playerRadius + v.radius * 0.65;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < minDist) {
        const push = minDist - d;
        outX += (dx / d) * push;
        outZ += (dz / d) * push;
        hit = true;
      }
    }
    return { x: outX, z: outZ, hit };
  }

  function setNightMode(isNight) {
    headMat.emissiveIntensity = isNight ? 3.8 : 0.6;
    tailMat.emissiveIntensity = isNight ? 3.2 : 0.65;
  }

  return {
    count: { vehicles: aiCars.length, pedestrians: peds.length },
    update,
    resolvePlayerCollision,
    setNightMode,
  };
}
