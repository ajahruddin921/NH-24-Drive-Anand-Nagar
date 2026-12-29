import * as THREE from 'three';

/**
 * Modular VEHICLES registry.
 * Add more vehicles here anytime with specs + a procedural 3D builder.
 */
export const VEHICLES = {
  thar: {
    id: 'thar',
    name: 'Mahindra Thar Roxx',
    shortName: 'Thar Roxx',
    category: '4x4 Off-Road SUV',
    audioProfile: 'suv',
    colorHex: 0xb91c1c, // Deep Crimson Metallic
    mass: 1980,
    maxSpeedKmh: 168,
    maxReverseKmh: 44,
    accel: 13.8,
    brakeForce: 26.0,
    reverseAccel: 9.2,
    asphaltGrip: 7.4,
    offroadGrip: 6.2,
    offroadTopSpeedFactor: 0.96, // Full off-road capability!
    driftFactor: 0.9,
    maxSteerAngle: 0.56,
    wheelbase: 2.85,
    trackWidth: 1.72,
    wheelRadius: 0.44,
    suspensionHeight: 0.14,
    suspensionTravel: 0.14,
    bodyRollGain: 0.082,
    pitchGain: 0.036,
    cockpitOffset: new THREE.Vector3(-0.36, 1.56, -0.14),
    cockpitLook: new THREE.Vector3(-0.36, 1.44, -14),
    hoodOffset: new THREE.Vector3(0, 1.66, -1.05),
    chaseOffset: new THREE.Vector3(0, 3.0, 6.8),
    chaseLookY: 1.35,
    builder: buildTharRoxx,
  },
  m5: {
    id: 'm5',
    name: 'BMW M5 Competition',
    shortName: 'BMW M5 Comp',
    category: 'Sports Sedan',
    audioProfile: 'sports',
    colorHex: 0x1d6fd6, // Brighter Marina Bay Blue Metallic
    mass: 1890,
    maxSpeedKmh: 285,
    maxReverseKmh: 58,
    accel: 22.8,
    brakeForce: 34.0,
    reverseAccel: 11.0,
    asphaltGrip: 9.2,
    offroadGrip: 4.1,
    offroadTopSpeedFactor: 0.62,
    driftFactor: 1.25,
    maxSteerAngle: 0.5,
    wheelbase: 2.98,
    trackWidth: 1.74,
    wheelRadius: 0.36,
    suspensionHeight: 0.06,
    suspensionTravel: 0.06,
    bodyRollGain: 0.042,
    pitchGain: 0.022,
    cockpitOffset: new THREE.Vector3(-0.34, 1.22, -0.18),
    cockpitLook: new THREE.Vector3(-0.34, 1.12, -16),
    hoodOffset: new THREE.Vector3(0, 1.24, -1.18),
    chaseOffset: new THREE.Vector3(0, 2.35, 6.3),
    chaseLookY: 0.95,
    builder: buildBmwM5,
  },
};

export const VEHICLE_ORDER = ['thar', 'm5'];

// ==================== SHARED PROCEDURAL HELPERS ====================

function createDashboardTexture(brand, accent = '#f59e0b') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px "Chakra Petch", sans-serif';
  ctx.fillText(brand, 28, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 54px "Chakra Petch", sans-serif';
  ctx.fillText('0 KM/H', 28, 114);
  // Subtle gauge ticks
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i < 5 ? '#22c55e' : i < 7 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(310 + i * 22, 92 - i * 4, 14, 30 + i * 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx, tex };
}

function updateDashboard(dash, speedKmh, rpmNorm, brand, accent = '#f59e0b') {
  const { ctx, tex } = dash;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px "Chakra Petch", sans-serif';
  ctx.fillText(brand, 28, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 54px "Chakra Petch", sans-serif';
  ctx.fillText(`${Math.round(Math.abs(speedKmh))} KM/H`, 28, 114);
  const litBars = Math.round(Math.min(1, rpmNorm) * 8);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i < litBars
      ? (i < 5 ? '#22c55e' : i < 7 ? '#f59e0b' : '#ef4444')
      : 'rgba(148,163,184,0.18)';
    ctx.fillRect(310 + i * 22, 92 - i * 4, 14, 30 + i * 4);
  }
  tex.needsUpdate = true;
}

function buildWheel({ radius, width, chunky = false, rimColor = 0x1e293b, caliperColor = null }) {
  const group = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15181c,
    roughness: chunky ? 0.92 : 0.78,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.25,
    metalness: 0.88,
  });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, chunky ? 20 : 28), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  tire.receiveShadow = true;
  group.add(tire);

  const rimRadius = radius * (chunky ? 0.58 : 0.69);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(rimRadius, rimRadius, width + 0.015, 20), rimMat);
  rim.rotation.z = Math.PI / 2;
  group.add(rim);

  // Spokes so wheel rotation is super obvious
  const spokeCount = chunky ? 5 : 7;
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.92 });
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, rimRadius * 1.65, 0.045), spokeMat);
    spoke.rotation.x = angle;
    group.add(spoke);
  }

  // Optional brake caliper disc visible on sports sedan
  if (caliperColor) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(rimRadius * 0.78, rimRadius * 0.78, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 })
    );
    disc.rotation.z = Math.PI / 2;
    group.add(disc);
    const caliper = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.2, 0.14),
      new THREE.MeshStandardMaterial({ color: caliperColor, roughness: 0.3, metalness: 0.4 })
    );
    caliper.position.set(0, 0.06, rimRadius * 0.5);
    group.add(caliper);
  }

  // Hub cap
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, width + 0.04, 12), rimMat);
  hub.rotation.z = Math.PI / 2;
  group.add(hub);

  return group;
}

function buildSteeringWheel(radius = 0.2, accentColor = 0xf59e0b) {
  const g = new THREE.Group();
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.2 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.25, metalness: 0.85 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.022, 10, 24), rimMat);
  const topMark = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.045, 0.045),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 })
  );
  topMark.position.set(0, radius, 0);
  const spokeL = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.85, 0.036, 0.02), trimMat);
  spokeL.position.set(-radius * 0.42, -0.01, 0);
  const spokeR = spokeL.clone();
  spokeR.position.x = radius * 0.42;
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.04, radius * 0.88, 0.02), trimMat);
  spokeB.position.set(0, -radius * 0.46, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 16), rimMat);
  hub.rotation.x = Math.PI / 2;
  g.add(rim, topMark, spokeL, spokeR, spokeB, hub);
  return g;
}

function createBeamFadeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 118, 4, 64, 72, 68);
  g.addColorStop(0.0, 'rgba(255, 245, 210, 0.95)');
  g.addColorStop(0.35, 'rgba(255, 240, 200, 0.42)');
  g.addColorStop(0.75, 'rgba(255, 232, 180, 0.08)');
  g.addColorStop(1.0, 'rgba(255, 232, 180, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sharedBeamTex = createBeamFadeTexture();

function attachHeadlightRig(body, headlightPositions, zFront) {
  const lightGroup = new THREE.Group();
  const spotLights = [];
  const beamCones = [];

  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3cc,
    map: sharedBeamTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  // Soft road-grazing illumination bounce ahead of the bumper
  const roadBounce = new THREE.PointLight(0xffefc2, 0, 32, 1.4);
  roadBounce.position.set(0, 0.85, zFront - 5.2);
  lightGroup.add(roadBounce);

  for (const pos of headlightPositions) {
    const spot = new THREE.SpotLight(0xfff1cc, 0, 105, Math.PI / 4.8, 0.65, 1.15);
    spot.position.set(pos.x, pos.y, zFront - 0.15);
    const target = new THREE.Object3D();
    target.position.set(pos.x * 0.85, pos.y - 1.15, zFront - 32);
    body.add(target);
    spot.target = target;
    spot.castShadow = false;
    lightGroup.add(spot);
    spotLights.push(spot);

    // Subtle ground-skimming feathered headlight pool ahead of car
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 26), coneMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(pos.x * 0.65, 0.24, zFront - 12.6);
    lightGroup.add(pool);
    beamCones.push(pool);
  }

  body.add(lightGroup);
  return { spotLights, beamCones, coneMat, roadBounce };
}

// ==================== VEHICLE 1: MAHINDRA THAR ROXX ====================

function buildTharRoxx(spec) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.colorHex,
    metalness: 0.52,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.25,
  });
  const blackTrimMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.72,
    metalness: 0.12,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f1c2b,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.68,
    clearcoat: 1.0,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfff1cc),
    emissiveIntensity: 0.4,
    roughness: 0.15,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: new THREE.Color(0xff2222),
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.3,
    metalness: 0.85,
  });

  // Lower chassis tub & rock sliders
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 4.35), blackTrimMat);
  chassis.position.set(0, 0.62, 0.05);
  chassis.castShadow = true;
  body.add(chassis);

  // Main boxy lower body
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.74, 4.32), paintMat);
  lowerBody.position.set(0, 1.05, 0.04);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  body.add(lowerBody);

  // Sculpted hood bulge
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.11, 1.28), paintMat);
  hood.position.set(0, 1.44, -1.42);
  hood.castShadow = true;
  body.add(hood);

  // Matte-black hardtop cabin greenhouse
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 2.75), blackTrimMat);
  cabinRoof.position.set(0, 2.02, 0.68);
  cabinRoof.castShadow = true;
  body.add(cabinRoof);

  // Upper pillar frame
  const cabinCore = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.58, 2.52), glassMat);
  cabinCore.position.set(0, 1.71, 0.66);
  body.add(cabinCore);

  // Body-colored B & C pillars & roof rails
  for (const sx of [-0.85, 0.85]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.12), paintMat);
    aPillar.position.set(sx, 1.71, -0.58);
    aPillar.rotation.x = -0.22;
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.14), blackTrimMat);
    bPillar.position.set(sx, 1.71, 0.36);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.24), paintMat);
    cPillar.position.set(sx, 1.71, 1.85);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.1), blackTrimMat);
    rail.position.set(sx * 0.86, 2.11, 0.68);
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 1.85), blackTrimMat);
    step.position.set(sx * 1.12, 0.54, 0.22);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.12), blackTrimMat);
    mirror.position.set(sx * 1.18, 1.5, -0.5);
    body.add(aPillar, bPillar, cPillar, rail, step, mirror);
  }

  // Signature Thar 6-slot vertical slatted front grille
  const grilleBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.44, 0.12), blackTrimMat);
  grilleBase.position.set(0, 1.14, -2.14);
  body.add(grilleBase);
  for (let i = -2.5; i <= 2.5; i += 1) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.14), paintMat);
    slot.position.set(i * 0.16, 1.14, -2.15);
    body.add(slot);
  }

  // Rugged front & rear bumpers + skid plate
  const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.26, 0.32), blackTrimMat);
  fBumper.position.set(0, 0.66, -2.2);
  fBumper.castShadow = true;
  const skid = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.1), silverMat);
  skid.position.set(0, 0.52, -2.26);
  skid.rotation.x = 0.5;
  const rBumper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.26, 0.3), blackTrimMat);
  rBumper.position.set(0, 0.66, 2.22);
  body.add(fBumper, skid, rBumper);

  // Fender flares over wheels
  const wheelOffsets = [
    { x: -spec.trackWidth / 2, z: -spec.wheelbase / 2, front: true },
    { x: spec.trackWidth / 2, z: -spec.wheelbase / 2, front: true },
    { x: -spec.trackWidth / 2, z: spec.wheelbase / 2, front: false },
    { x: spec.trackWidth / 2, z: spec.wheelbase / 2, front: false },
  ];
  for (const wo of wheelOffsets) {
    const flare = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.02), blackTrimMat);
    flare.position.set(wo.x * 1.12, 1.02, wo.z);
    body.add(flare);
  }

  // Iconic round LED halo headlights
  for (const hx of [-0.72, 0.72]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 18), headMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(hx, 1.14, -2.14);
    body.add(lamp);
  }

  // Square LED tail/brake lights
  for (const tx of [-0.78, 0.78]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.1), tailMat);
    tail.position.set(tx, 1.1, 2.2);
    body.add(tail);
  }

  // Tailgate-mounted spare tire!
  const spare = buildWheel({ radius: spec.wheelRadius * 0.94, width: 0.28, chunky: true, rimColor: 0x0f172a });
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0.05, 1.26, 2.38);
  body.add(spare);

  // Interior dashboard + rotating steering wheel (Cockpit View)
  const dashObj = createDashboardTexture('THAR ROXX 4x4', '#ef4444');
  const dashMesh = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.32, 0.42), blackTrimMat);
  dashMesh.position.set(0, 1.32, -0.44);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.17),
    new THREE.MeshBasicMaterial({ map: dashObj.tex })
  );
  screen.position.set(-0.32, 1.44, -0.22);
  const steeringWheel = buildSteeringWheel(0.19, '#ef4444');
  steeringWheel.position.set(-0.42, 1.38, -0.2);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.56, 0.16), blackTrimMat);
  seatBack.position.set(0, 1.56, 0.55);
  body.add(dashMesh, screen, steeringWheel, seatBack);

  // Wheels (mounted on steering pivots for front axle)
  const wheels = [];
  const frontPivots = [];
  for (const wo of wheelOffsets) {
    const pivot = new THREE.Group();
    pivot.position.set(wo.x, spec.wheelRadius, wo.z);
    const wheelMesh = buildWheel({
      radius: spec.wheelRadius,
      width: 0.31,
      chunky: true,
      rimColor: 0x111827,
    });
    pivot.add(wheelMesh);
    root.add(pivot);
    wheels.push(wheelMesh);
    if (wo.front) frontPivots.push(pivot);
  }

  const headRig = attachHeadlightRig(body, [{ x: -0.72, y: 1.14 }, { x: 0.72, y: 1.14 }], -2.14);

  return {
    root,
    body,
    wheels,
    frontPivots,
    steeringWheel,
    headMat,
    tailMat,
    headRig,
    dash: dashObj,
    dashBrand: 'THAR ROXX 4x4',
    dashAccent: '#ef4444',
  };
}

// ==================== VEHICLE 2: BMW M5 COMPETITION ====================

function buildBmwM5(spec) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.colorHex,
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.5,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x11161f,
    roughness: 0.28,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1624,
    roughness: 0.06,
    metalness: 0.15,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xeef6ff),
    emissiveIntensity: 0.55,
    roughness: 0.1,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x881313,
    emissive: new THREE.Color(0xff1e2d),
    emissiveIntensity: 0.55,
    roughness: 0.18,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.95,
  });

  // Low aggressive lower body shell
  const baseBody = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 4.86), paintMat);
  baseBody.position.set(0, 0.62, 0.0);
  baseBody.castShadow = true;
  baseBody.receiveShadow = true;
  body.add(baseBody);

  // Front sculpted aerodynamic nose slope
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.34, 1.55), paintMat);
  nose.position.set(0, 0.82, -1.55);
  nose.rotation.x = 0.09;
  nose.castShadow = true;
  body.add(nose);

  // Side skirts & front carbon splitter & rear diffuser
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.08, 0.44), carbonMat);
  splitter.position.set(0, 0.31, -2.3);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.16, 0.28), carbonMat);
  diffuser.position.set(0, 0.35, 2.38);
  body.add(splitter, diffuser);

  for (const sx of [-0.96, 0.96]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.85), carbonMat);
    skirt.position.set(sx, 0.34, 0);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.18), carbonMat);
    mirror.position.set(sx * 1.07, 1.02, -0.58);
    body.add(skirt, mirror);
  }

  // Sleek fastback cabin greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.48, 2.35), glassMat);
  cabin.position.set(0, 1.12, 0.12);
  body.add(cabin);

  // Exposed carbon-fiber M roof panel
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 1.85), carbonMat);
  roof.position.set(0, 1.38, 0.16);
  roof.castShadow = true;
  body.add(roof);

  // Sloped windshield & rear glass frames
  const aL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.1), paintMat);
  aL.position.set(-0.78, 1.12, -0.96);
  aL.rotation.x = -0.64;
  const aR = aL.clone();
  aR.position.x = 0.78;
  const cL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.54, 0.18), paintMat);
  cL.position.set(-0.78, 1.12, 1.24);
  cL.rotation.x = 0.72;
  const cR = cL.clone();
  cR.position.x = 0.78;
  body.add(aL, aR, cL, cR);

  // Rear carbon lip spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.06, 0.18), carbonMat);
  spoiler.position.set(0, 0.96, 2.36);
  spoiler.castShadow = true;
  body.add(spoiler);

  // BMW Twin Kidney Grille
  for (const gx of [-0.26, 0.26]) {
    const kidney = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.08), carbonMat);
    kidney.position.set(gx, 0.68, -2.42);
    body.add(kidney);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.09), chromeMat);
    frame.position.set(gx, 0.82, -2.42);
    body.add(frame);
  }

  // Sharp quad-LED M5 headlights
  for (const hx of [-0.72, 0.72]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.08), headMat);
    lamp.position.set(hx, 0.76, -2.42);
    body.add(lamp);
  }

  // L-shaped M LED tail/brake lights
  for (const tx of [-0.68, 0.68]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.08), tailMat);
    tail.position.set(tx, 0.78, 2.42);
    body.add(tail);
  }

  // Quad M exhaust tips
  for (const ex of [-0.62, -0.44, 0.44, 0.62]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.2, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.34, 2.48);
    body.add(pipe);
  }

  // M Cockpit dashboard & steering wheel
  const dashObj = createDashboardTexture('M5 COMPETITION', '#38bdf8');
  const dashMesh = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.28, 0.42), carbonMat);
  dashMesh.position.set(0, 0.94, -0.46);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.18),
    new THREE.MeshBasicMaterial({ map: dashObj.tex })
  );
  screen.position.set(-0.28, 1.05, -0.24);
  const steeringWheel = buildSteeringWheel(0.18, '#38bdf8');
  steeringWheel.position.set(-0.4, 0.99, -0.22);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 0.16), carbonMat);
  seatBack.position.set(0, 1.12, 0.58);
  body.add(dashMesh, screen, steeringWheel, seatBack);

  // Wheels (low-profile sports tires with gold brake calipers)
  const wheelOffsets = [
    { x: -spec.trackWidth / 2, z: -spec.wheelbase / 2, front: true },
    { x: spec.trackWidth / 2, z: -spec.wheelbase / 2, front: true },
    { x: -spec.trackWidth / 2, z: spec.wheelbase / 2, front: false },
    { x: spec.trackWidth / 2, z: spec.wheelbase / 2, front: false },
  ];
  const wheels = [];
  const frontPivots = [];
  for (const wo of wheelOffsets) {
    const pivot = new THREE.Group();
    pivot.position.set(wo.x, spec.wheelRadius, wo.z);
    const wheelMesh = buildWheel({
      radius: spec.wheelRadius,
      width: 0.29,
      chunky: false,
      rimColor: 0x3f3f46,
      caliperColor: 0xf59e0b,
    });
    pivot.add(wheelMesh);
    root.add(pivot);
    wheels.push(wheelMesh);
    if (wo.front) frontPivots.push(pivot);
  }

  const headRig = attachHeadlightRig(body, [{ x: -0.72, y: 0.76 }, { x: 0.72, y: 0.76 }], -2.42);

  return {
    root,
    body,
    wheels,
    frontPivots,
    steeringWheel,
    headMat,
    tailMat,
    headRig,
    dash: dashObj,
    dashBrand: 'M5 COMPETITION',
    dashAccent: '#38bdf8',
  };
}

// ==================== VEHICLE CONTROLLER & PHYSICS ====================

export class VehicleController {
  constructor(scene, initialId = 'thar') {
    this.scene = scene;
    this.currentId = initialId;
    this.spec = VEHICLES[initialId];
    this.rig = this.spec.builder(this.spec);
    this.scene.add(this.rig.root);

    // Kinematic state
    this.pos = new THREE.Vector3(0, 0.15, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = 0; // radians, 0 faces -Z
    this.pitch = 0; // terrain/bridge slope pitch
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.forwardSpeed = 0;
    this.lateralSlip = 0;
    this.rpmNorm = 0.1;
    this.gear = 'N';
    this.surface = 'asphalt';
    this.headlightsOn = false;
    this.isBraking = false;
    this.isReversing = false;

    // Suspension bounce visuals
    this.suspPitch = 0;
    this.suspRoll = 0;
    this.suspBounce = 0;
    this.suspVel = 0;
    this.time = 0;
  }

  setHeadlights(on) {
    this.headlightsOn = Boolean(on);
    const { headRig, headMat } = this.rig;
    const intensity = this.headlightsOn ? 92 : 0;
    for (const s of headRig.spotLights) s.intensity = intensity;
    if (headRig.roadBounce) headRig.roadBounce.intensity = this.headlightsOn ? 24 : 0;
    headRig.coneMat.opacity = this.headlightsOn ? 0.24 : 0.0;
    headMat.emissiveIntensity = this.headlightsOn ? 4.4 : 0.45;
  }

  placeAt({ x, y = 0.15, z, yaw = 0 }) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.steerAngle = 0;
    this.forwardSpeed = 0;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.gear = 'N';
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(0, this.yaw, 0);
  }

  switchVehicle(newId) {
    if (!VEHICLES[newId] || newId === this.currentId) return this.spec;
    this.scene.remove(this.rig.root);
    const prevHeadlights = this.headlightsOn;
    this.currentId = newId;
    this.spec = VEHICLES[newId];
    this.rig = this.spec.builder(this.spec);
    this.scene.add(this.rig.root);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.setHeadlights(prevHeadlights);
    return this.spec;
  }

  update(dt, input, mapApi) {
    this.time += dt;
    const sp = this.spec;

    // Surface check under car (passes current y so driving under NH-24 flyover works!)
    const surfInfo = mapApi.sampleSurfaceAt(this.pos.x, this.pos.z, this.pos.y);
    this.surface = surfInfo.surface;
    const isOffroad = surfInfo.surface !== 'asphalt' && surfInfo.surface !== 'bridge';

    // Sample slightly ahead along car heading to compute smooth bridge ramp pitch
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const probeAhead = mapApi.sampleSurfaceAt(this.pos.x + fwdX * 2.2, this.pos.z + fwdZ * 2.2, this.pos.y);
    const probeBehind = mapApi.sampleSurfaceAt(this.pos.x - fwdX * 2.2, this.pos.z - fwdZ * 2.2, this.pos.y);
    const targetPitch = Math.atan2(probeAhead.height - probeBehind.height, 4.4);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 10);

    // Steering input smoothed and speed-damped
    const steerInput = Math.max(-1, Math.min(1, input.steer));
    const speedRatio = Math.min(1, Math.abs(this.forwardSpeed) / 48);
    const targetSteer = steerInput * sp.maxSteerAngle * (1 - speedRatio * 0.48);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 8.5);

    // Decompose velocity into car local frame
    let vFwd = this.vel.x * fwdX + this.vel.z * fwdZ;
    let vLat = this.vel.x * rightX + this.vel.z * rightZ;

    // Determine throttle / braking / reverse cleanly
    const gas = input.throttle ? 1 : 0;
    const brake = input.brake ? 1 : 0;
    this.isBraking = false;
    this.isReversing = false;

    const topMs = (sp.maxSpeedKmh / 3.6) * (isOffroad ? sp.offroadTopSpeedFactor : 1.0);
    const revTopMs = sp.maxReverseKmh / 3.6;

    let accelCmd = 0;
    if (gas > 0) {
      if (vFwd < -0.5) {
        accelCmd = sp.brakeForce;
        this.isBraking = true;
      } else {
        // Slightly stronger low-end torque curve
        const torqueFactor = 1.18 - Math.min(0.88, Math.abs(vFwd) / Math.max(1, topMs));
        accelCmd = sp.accel * torqueFactor;
      }
    } else if (brake > 0) {
      if (vFwd > 0.8) {
        accelCmd = -sp.brakeForce;
        this.isBraking = true;
      } else {
        accelCmd = -sp.reverseAccel;
        this.isReversing = true;
      }
    } else {
      // Natural engine braking & rolling resistance
      const drag = isOffroad && sp.id !== 'thar' ? 3.2 : 1.85;
      if (Math.abs(vFwd) < 0.25) vFwd = 0;
      else accelCmd = -Math.sign(vFwd) * drag;
    }

    // Water wading drag
    if (surfInfo.surface === 'water') {
      accelCmd -= Math.sign(vFwd) * Math.min(Math.abs(vFwd) * 2.1, 7.5);
    }

    vFwd += accelCmd * dt;
    vFwd = Math.max(-revTopMs, Math.min(topMs, vFwd));

    // Steering angular velocity (weighted bicycle-style kinematics)
    const dirSign = vFwd >= -0.05 ? 1 : -1;
    const turnSpeedFactor = Math.min(1, Math.abs(vFwd) / 6.5);
    const yawRate =
      (vFwd / sp.wheelbase) * Math.tan(this.steerAngle) * (isOffroad ? 0.92 : 1.05) * (0.42 + 0.58 * turnSpeedFactor);
    if (Math.abs(vFwd) > 0.2) {
      this.yaw += yawRate * dt;
    }

    // Lateral grip (allows controllable high-speed drifting on M5!)
    const grip = isOffroad ? sp.offroadGrip : sp.asphaltGrip;
    const dampFactor = Math.exp(-grip * (this.isBraking ? 0.72 : 1.0) * dt);
    const prevLat = vLat;
    vLat *= dampFactor;
    this.lateralSlip = Math.min(1, Math.abs(prevLat) / 7.5);

    // Reconstruct world velocity
    const nFwdX = -Math.sin(this.yaw);
    const nFwdZ = -Math.cos(this.yaw);
    const nRightX = Math.cos(this.yaw);
    const nRightZ = -Math.sin(this.yaw);

    this.vel.x = nFwdX * vFwd + nRightX * vLat;
    this.vel.z = nFwdZ * vFwd + nRightZ * vLat;

    // Integrate position & resolve building/bridge guardrail collisions
    const nextX = this.pos.x + this.vel.x * dt;
    const nextZ = this.pos.z + this.vel.z * dt;
    const col = mapApi.resolveCollisions(nextX, nextZ, this.pos.y, 1.65);
    if (col.hit) {
      this.vel.multiplyScalar(0.55);
      this.suspVel += 0.9;
    }
    this.pos.x = col.x;
    this.pos.z = col.z;

    // Follow road / bridge deck elevation smoothly
    const newSurf = mapApi.sampleSurfaceAt(this.pos.x, this.pos.z, this.pos.y);
    const targetY = newSurf.height;
    this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * 16);

    // Store telemetry
    this.forwardSpeed = vFwd;
    this.speedMs = Math.hypot(this.vel.x, this.vel.z);
    this.speedKmh = this.speedMs * 3.6;

    if (vFwd < -0.6) {
      this.gear = 'R';
      this.rpmNorm = Math.min(0.85, Math.abs(vFwd) / revTopMs);
    } else if (this.speedKmh < 1.2 && gas === 0) {
      this.gear = 'N';
      this.rpmNorm = 0.08 + Math.sin(this.time * 18) * 0.01;
    } else {
      this.gear = 'D';
      // Realistic simulated 6-speed gear shift RPM sawtooth
      const gearRatio = (this.speedKmh / sp.maxSpeedKmh) * 5.2;
      this.rpmNorm = Math.min(1.0, 0.22 + (gearRatio % 1) * 0.72 + (gas > 0 ? 0.08 : -0.1));
    }

    // Dynamic chassis suspension bounce / squat / dive / body roll
    const targetSuspPitch = THREE.MathUtils.clamp(-accelCmd * 0.0028, -sp.pitchGain, sp.pitchGain);
    const targetSuspRoll = THREE.MathUtils.clamp(yawRate * vFwd * 0.0045 * dirSign, -sp.bodyRollGain, sp.bodyRollGain);
    this.suspPitch += (targetSuspPitch - this.suspPitch) * Math.min(1, dt * 9);
    this.suspRoll += (targetSuspRoll - this.suspRoll) * Math.min(1, dt * 8);

    // Subtle off-road suspension travel bump impulse
    if (isOffroad && this.speedMs > 2) {
      const bump = Math.sin(this.time * 19 + this.pos.x * 0.4) * Math.cos(this.time * 11 + this.pos.z * 0.4);
      this.suspVel += bump * sp.suspensionTravel * 9.0 * dt;
    }
    this.suspVel += -this.suspBounce * 42 * dt;
    this.suspVel *= Math.exp(-7.5 * dt);
    this.suspBounce = THREE.MathUtils.clamp(this.suspBounce + this.suspVel * dt, -sp.suspensionTravel, sp.suspensionTravel);

    // Apply transforms to vehicle rig
    this.rig.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.rig.root.rotation.order = 'YXZ';
    this.rig.root.rotation.y = this.yaw;
    this.rig.root.rotation.x = this.pitch;
    this.rig.root.rotation.z = 0;

    this.rig.body.position.y = this.suspBounce;
    this.rig.body.rotation.x = this.suspPitch;
    this.rig.body.rotation.z = this.suspRoll;

    // Spin wheels & steer front axle pivots
    this.wheelSpin -= (vFwd / sp.wheelRadius) * dt;
    for (const w of this.rig.wheels) w.rotation.x = this.wheelSpin;
    for (const fp of this.rig.frontPivots) fp.rotation.y = this.steerAngle * 1.15;

    // Rotate interior steering wheel for Cockpit view
    this.rig.steeringWheel.rotation.z = -this.steerAngle * 2.8;

    // Update glowing brake lights (triggers UnrealBloomPass!)
    const brakeGlow = this.isBraking || this.isReversing ? 5.2 : this.headlightsOn ? 1.55 : 0.45;
    this.rig.tailMat.emissiveIntensity = brakeGlow;

    // Update live interior digital instrument cluster
    if (Math.floor(this.time * 15) !== Math.floor((this.time - dt) * 15)) {
      updateDashboard(this.rig.dash, this.speedKmh, this.rpmNorm, this.rig.dashBrand, this.rig.dashAccent);
    }

    return {
      speedKmh: this.speedKmh,
      rpmNorm: this.rpmNorm,
      gear: this.gear,
      surface: this.surface,
      offroad: isOffroad,
      slip: this.lateralSlip,
      braking: this.isBraking,
      throttle: gas,
      steerNorm: this.steerAngle / sp.maxSteerAngle,
    };
  }
}
