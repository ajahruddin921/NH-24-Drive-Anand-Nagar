import * as THREE from 'three';

/**
 * Modular VEHICLES registry.
 * Sole Hero Car: BMW M5 Competition (metallic Marina Bay Blue clearcoat finish).
 */
export const VEHICLES = {
  m5: {
    id: 'm5',
    name: 'BMW M5 Competition',
    shortName: 'BMW M5 Comp',
    category: 'Sports Sedan',
    audioProfile: 'sports',
    colorHex: 0xc9c7c1, // Exact reference Chalk / Light Warm Silver-Grey Metallic
    mass: 1925,
    maxSpeedKmh: 260,
    maxReverseKmh: 36,
    maxSteerLowSpeed: 0.44, // Snappy parking / town turn (~25 deg)
    maxSteerHighSpeed: 0.095, // Calm planted highway steering
    wheelbase: 2.98,
    trackWidth: 1.76,
    wheelRadius: 0.36,
    suspensionTravel: 0.055,
    bodyRollGain: 0.036,
    pitchGain: 0.022,
    cockpitOffset: new THREE.Vector3(-0.34, 1.21, -0.18),
    cockpitLook: new THREE.Vector3(-0.34, 1.12, -16),
    hoodOffset: new THREE.Vector3(0, 1.22, -1.16),
    chaseOffset: new THREE.Vector3(0, 2.28, 6.25),
    chaseLookY: 0.94,
    builder: buildBmwM5,
  },
};

export const VEHICLE_ORDER = ['m5'];

// ==================== SHARED PROCEDURAL HELPERS ====================

function createContactShadowTexture() {
  const w = 256, h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Soft wide ambient underbody shadow
  const bodyGrad = ctx.createRadialGradient(w / 2, h / 2, 18, w / 2, h / 2, h * 0.49);
  bodyGrad.addColorStop(0.0, 'rgba(6, 8, 12, 0.88)');
  bodyGrad.addColorStop(0.42, 'rgba(8, 10, 14, 0.62)');
  bodyGrad.addColorStop(0.75, 'rgba(10, 12, 16, 0.22)');
  bodyGrad.addColorStop(1.0, 'rgba(10, 12, 16, 0.0)');
  ctx.save();
  ctx.scale(0.68, 1.0);
  ctx.translate(w * 0.235, 0);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(-60, 0, w + 120, h);
  ctx.restore();

  // Four tight darker tire contact patches
  const tires = [
    [w * 0.21, h * 0.21],
    [w * 0.79, h * 0.21],
    [w * 0.21, h * 0.79],
    [w * 0.79, h * 0.79],
  ];
  for (const [tx, ty] of tires) {
    const tg = ctx.createRadialGradient(tx, ty, 3, tx, ty, 36);
    tg.addColorStop(0.0, 'rgba(0, 0, 0, 0.92)');
    tg.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
    tg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.ellipse(tx, ty, 24, 44, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLicensePlateTexture(text = 'UP 53 NH 0024') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 54, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 27, 94);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 54px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 282, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDashboardTexture(brand, accent = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dash = { canvas: c, ctx, tex };
  updateDashboard(dash, 0, 0.08, brand, accent);
  return dash;
}

function updateDashboard(dash, speedKmh, rpmNorm, brand, accent = '#38bdf8') {
  const { ctx, tex } = dash;
  ctx.fillStyle = '#090e18';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText(brand, 28, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillText(`${Math.round(Math.abs(speedKmh))} KM/H`, 28, 116);
  const litBars = Math.round(Math.min(1, rpmNorm) * 8);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i < litBars
      ? (i < 5 ? '#22c55e' : i < 7 ? '#f59e0b' : '#ef4444')
      : 'rgba(148,163,184,0.18)';
    ctx.fillRect(310 + i * 22, 92 - i * 4, 14, 30 + i * 4);
  }
  tex.needsUpdate = true;
}

function buildMultiSpokeWheel({ radius, width, rimColor = 0x2c3038, caliperColor = 0xd4a017 }) {
  const group = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.86,
    metalness: 0.04,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.16,
    metalness: 0.92,
  });
  const spokeMat = new THREE.MeshStandardMaterial({
    color: 0x16181d, // Gloss-black M Competition Y-spokes matching reference photo
    roughness: 0.16,
    metalness: 0.92,
  });

  // Tire carcass + subtle rounded shoulder
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 32), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  tire.receiveShadow = true;
  group.add(tire);

  const rimR = radius * 0.74;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, width + 0.014, 24), rimMat);
  barrel.rotation.z = Math.PI / 2;
  group.add(barrel);

  // Outer gloss-black lip ring
  const lipL = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.96, 0.012, 8, 28), spokeMat);
  lipL.rotation.y = Math.PI / 2;
  lipL.position.x = -width * 0.5 - 0.008;
  const lipR = lipL.clone();
  lipR.position.x = width * 0.5 + 0.008;
  group.add(lipL, lipR);

  // 10 multi-spoke gloss-black M spokes
  const spokeCount = 10;
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.028, rimR * 1.66, 0.024), spokeMat);
    spoke.rotation.x = angle;
    group.add(spoke);
  }

  // Brake rotor disc + bold red M caliper
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, 0.06, 20),
    new THREE.MeshStandardMaterial({ color: 0x6f757e, roughness: 0.32, metalness: 0.85 })
  );
  disc.rotation.z = Math.PI / 2;
  group.add(disc);

  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.21, 0.13),
    new THREE.MeshStandardMaterial({ color: caliperColor, roughness: 0.24, metalness: 0.35 })
  );
  caliper.position.set(0, 0.05, rimR * 0.52);
  group.add(caliper);

  // Center cap
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, width + 0.04, 16), rimMat);
  hub.rotation.z = Math.PI / 2;
  group.add(hub);

  return group;
}

function buildSteeringWheel(radius = 0.18, accentColor = '#38bdf8') {
  const g = new THREE.Group();
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.55, metalness: 0.2 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x76808f, roughness: 0.25, metalness: 0.85 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.022, 10, 26), rimMat);
  const topMark = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.042, 0.042),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 })
  );
  topMark.position.set(0, radius, 0);
  const spokeL = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.82, 0.036, 0.02), trimMat);
  spokeL.position.set(-radius * 0.4, -0.01, 0);
  const spokeR = spokeL.clone();
  spokeR.position.x = radius * 0.4;
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.04, radius * 0.86, 0.02), trimMat);
  spokeB.position.set(0, -radius * 0.45, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), rimMat);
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
  g.addColorStop(0.0, 'rgba(255, 245, 210, 0.92)');
  g.addColorStop(0.35, 'rgba(255, 240, 200, 0.36)');
  g.addColorStop(0.75, 'rgba(255, 232, 180, 0.06)');
  g.addColorStop(1.0, 'rgba(255, 232, 180, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sharedBeamTex = createBeamFadeTexture();
const sharedContactShadowTex = createContactShadowTexture();
const sharedPlateTex = createLicensePlateTexture('UP 53 NH 0024');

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

  const roadBounce = new THREE.PointLight(0xffefc2, 0, 30, 1.45);
  roadBounce.position.set(0, 0.85, zFront - 5.2);
  lightGroup.add(roadBounce);

  for (const pos of headlightPositions) {
    const spot = new THREE.SpotLight(0xfff4da, 0, 110, Math.PI / 4.8, 0.65, 1.15);
    spot.position.set(pos.x, pos.y, zFront - 0.15);
    const target = new THREE.Object3D();
    target.position.set(pos.x * 0.82, pos.y - 1.15, zFront - 34);
    body.add(target);
    spot.target = target;
    spot.castShadow = false;
    lightGroup.add(spot);
    spotLights.push(spot);

    const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 26), coneMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(pos.x * 0.65, 0.24, zFront - 12.8);
    lightGroup.add(pool);
    beamCones.push(pool);
  }

  body.add(lightGroup);
  return { spotLights, beamCones, coneMat, roadBounce };
}

// ==================== HERO CAR: BMW M5 COMPETITION ====================

function buildBmwM5(spec) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Soft dark Contact Shadow grounded directly under tires & chassis
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.05, 5.85),
    new THREE.MeshBasicMaterial({
      map: sharedContactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.colorHex,
    metalness: 0.38,
    roughness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    reflectivity: 1.0,
    envMapIntensity: 1.75,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x0f1217,
    roughness: 0.22,
    metalness: 0.65,
    envMapIntensity: 1.25,
  });
  const trimBlackMat = new THREE.MeshStandardMaterial({
    color: 0x0c0e12,
    roughness: 0.18,
    metalness: 0.68,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x080f18,
    roughness: 0.04,
    metalness: 0.2,
    transparent: true,
    opacity: 0.84,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.9,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xf0f7ff),
    emissiveIntensity: 0.8,
    roughness: 0.08,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xe6f1ff),
    emissiveIntensity: 1.45,
    roughness: 0.1,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: new THREE.Color(0xff1424),
    emissiveIntensity: 0.78,
    roughness: 0.15,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4049, // Dark black-chrome quad exhaust tips matching reference photo
    roughness: 0.18,
    metalness: 0.96,
  });
  const badgeMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    emissive: new THREE.Color(0x0f2557),
    emissiveIntensity: 0.2,
    roughness: 0.2,
    metalness: 0.8,
  });
  const amberReflMat = new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.35 });

  // Main wide-body sculpted lower shell (Extruded profile for realistic BMW M5 sedan silhouette!)
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-2.42, 0.32); // rear bumper bottom
  sideShape.lineTo(2.26, 0.32);  // front splitter bottom
  sideShape.lineTo(2.44, 0.44);  // front bumper face
  sideShape.lineTo(2.4, 0.76);   // front nose grille top
  sideShape.quadraticCurveTo(2.05, 0.9, 1.05, 0.95); // sculpted hood slope
  sideShape.lineTo(0.32, 1.39);  // raked windshield to roof front
  sideShape.lineTo(-0.78, 1.39); // fastback carbon roof
  sideShape.lineTo(-1.66, 0.99); // rear glass slope
  sideShape.lineTo(-2.36, 0.93); // trunk deck + subtle ducktail
  sideShape.lineTo(-2.44, 0.76); // rear tail face
  sideShape.lineTo(-2.46, 0.46);
  sideShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.055,
    bevelSegments: 4,
  });
  // Rotate so shape +X maps to car -Z (front) and extruded Z centers on X=0
  bodyGeo.translate(0, 0, -0.86);
  bodyGeo.rotateY(Math.PI / 2);
  const bodyShell = new THREE.Mesh(bodyGeo, paintMat);
  bodyShell.castShadow = true;
  bodyShell.receiveShadow = true;
  body.add(bodyShell);

  // Subtle hood power-dome crease
  const powerDome = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.055, 1.24), paintMat);
  powerDome.position.set(0, 0.925, -1.52);
  powerDome.rotation.x = 0.085;
  body.add(powerDome);

  // Exposed gloss-black M roof cap
  const carbonRoof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.045, 1.28), trimBlackMat);
  carbonRoof.position.set(0, 1.445, 0.2);
  carbonRoof.castShadow = true;
  body.add(carbonRoof);

  // Shark-fin antenna
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 4), trimBlackMat);
  fin.scale.set(0.45, 1, 1.6);
  fin.position.set(0, 1.5, 0.72);
  body.add(fin);

  // Side sills, flared M wide-body fenders, amber front marker & gloss-black M mirrors
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.07, 0.36), trimBlackMat);
  frontSplitter.position.set(0, 0.31, -2.32);
  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.22, 0.24), trimBlackMat);
  rearDiffuser.position.set(0, 0.36, 2.38);
  body.add(frontSplitter, rearDiffuser);

  // Aggressive vertical diffuser fins (from rear reference photo)
  for (const fx of [-0.26, -0.09, 0.09, 0.26]) {
    const df = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.26), trimBlackMat);
    df.position.set(fx, 0.35, 2.4);
    body.add(df);
  }

  for (const sx of [-0.95, 0.95]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 2.7), trimBlackMat);
    skirt.position.set(sx, 0.34, 0.02);
    const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.06), trimBlackMat);
    mirrorStem.position.set(sx * 0.98, 1.05, -0.58);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.16), trimBlackMat);
    mirrorCap.position.set(sx * 1.08, 1.07, -0.58);
    const gill = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.36), trimBlackMat);
    gill.position.set(sx * 1.01, 0.7, -1.04);
    const amber = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.04), amberReflMat);
    amber.position.set(sx * 1.02, 0.56, -1.94);
    const rRefl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), tailMat);
    rRefl.position.set(sx * 0.92, 0.44, 2.46);
    body.add(skirt, mirrorStem, mirrorCap, gill, amber, rRefl);
  }

  // Front & rear recessed reflective tinted glass panels
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 0.86), glassMat);
  windshield.position.set(0, 1.2, -0.68);
  windshield.rotation.x = -1.04;
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.88), glassMat);
  rearGlass.position.set(0, 1.22, 1.2);
  rearGlass.rotation.x = 1.15;
  rearGlass.rotation.y = Math.PI;
  body.add(windshield, rearGlass);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.34, 1.72), glassMat);
  sideWin.position.set(0, 1.19, 0.24);
  body.add(sideWin);

  // Aggressive M-sport front bumper intakes
  for (const ix of [-0.66, 0.66]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.08), trimBlackMat);
    intake.position.set(ix, 0.45, -2.44);
    body.add(intake);
  }
  const centerIntake = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.08), trimBlackMat);
  centerIntake.position.set(0, 0.41, -2.45);
  body.add(centerIntake);

  // Iconic gloss-black Double Kidney Grille with twin M slats
  for (const gx of [-0.26, 0.26]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.07), trimBlackMat);
    rim.position.set(gx, 0.67, -2.44);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.23, 0.08), carbonMat);
    inner.position.set(gx, 0.67, -2.445);
    body.add(rim, inner);
    for (let s = -0.14; s <= 0.14; s += 0.07) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.22, 0.09), trimBlackMat);
      slat.position.set(gx + s, 0.67, -2.45);
      body.add(slat);
    }
  }

  // BMW Roundel badges (hood & trunk)
  const frontBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 16), badgeMat);
  frontBadge.position.set(0, 0.85, -2.3);
  frontBadge.rotation.x = 0.3;
  const rearBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 16), badgeMat);
  rearBadge.position.set(0, 0.83, 2.45);
  rearBadge.rotation.x = Math.PI / 2;
  body.add(frontBadge, rearBadge);

  // Sharp BMW Quad Angel-Eye LED Headlights
  for (const hx of [-0.71, 0.71]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.07), trimBlackMat);
    housing.position.set(hx, 0.73, -2.43);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.085), drlMat);
    drl.position.set(hx, 0.7, -2.435);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.08), headMat);
    lens.position.set(hx, 0.75, -2.435);
    body.add(housing, drl, lens);
  }

  // Gloss-black M trunk lip spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.055, 0.17), trimBlackMat);
  spoiler.position.set(0, 0.99, 2.34);
  spoiler.castShadow = true;
  body.add(spoiler);

  // Smoked black-trimmed bold red L-shaped M LED taillights (matching reference photo!)
  for (const tx of [-0.66, 0.66]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.19, 0.075), trimBlackMat);
    bezel.position.set(tx, 0.77, 2.442);
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.082), tailMat);
    barTop.position.set(tx, 0.785, 2.452);
    const barSide = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.082), tailMat);
    barSide.position.set(tx + Math.sign(tx) * 0.15, 0.72, 2.452);
    body.add(bezel, barTop, barSide);
  }

  // License plates (front & rear)
  const plateMat = new THREE.MeshStandardMaterial({ map: sharedPlateTex, roughness: 0.42 });
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.13), plateMat);
  rPlate.position.set(0, 0.63, 2.47);
  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), plateMat);
  fPlate.position.set(0, 0.49, -2.48);
  fPlate.rotation.y = Math.PI;
  body.add(rPlate, fPlate);

  // Quad M dark-chrome exhaust tips
  for (const ex of [-0.62, -0.45, 0.45, 0.62]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.22, 14), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.34, 2.48);
    body.add(pipe);
  }

  // Cockpit dashboard + steering wheel + opaque rear seatback bulkhead
  const dashObj = createDashboardTexture('M5 COMPETITION', '#ef4444');
  const dashMesh = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.26, 0.42), carbonMat);
  dashMesh.position.set(0, 0.96, -0.46);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.17),
    new THREE.MeshBasicMaterial({ map: dashObj.tex })
  );
  screen.position.set(-0.28, 1.07, -0.24);
  const steeringWheel = buildSteeringWheel(0.17, '#ef4444');
  steeringWheel.position.set(-0.34, 1.01, -0.24);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 0.16), trimBlackMat);
  seatBack.position.set(0, 1.12, 0.62);
  body.add(dashMesh, screen, steeringWheel, seatBack);

  // Gloss-black multi-spoke M alloy wheels + red M brake calipers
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
    const wheelMesh = buildMultiSpokeWheel({
      radius: spec.wheelRadius,
      width: 0.29,
      rimColor: 0x0e1014,
      caliperColor: 0xc91c1c,
    });
    pivot.add(wheelMesh);
    root.add(pivot);
    wheels.push(wheelMesh);
    if (wo.front) frontPivots.push(pivot);
  }

  const headRig = attachHeadlightRig(body, [{ x: -0.71, y: 0.73 }, { x: 0.71, y: 0.73 }], -2.44);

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
    dashAccent: '#ef4444',
  };
}

// ==================== 60HZ SUB-STEPPED DRIVING PHYSICS ====================

const FIXED_DT = 1 / 60;

export class VehicleController {
  constructor(scene, initialId = 'm5') {
    this.scene = scene;
    this.currentId = VEHICLES[initialId] ? initialId : 'm5';
    this.spec = VEHICLES[this.currentId];
    this.rig = this.spec.builder(this.spec);
    this.scene.add(this.rig.root);

    // Kinematic state
    this.pos = new THREE.Vector3(0, 0.12, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = 0; // radians, 0 faces -Z
    this.yawRate = 0;
    this.pitch = 0;
    this.steerAngle = 0;
    this.steerNormalized = 0;
    this.wheelSpin = 0;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.forwardSpeed = 0;
    this.lateralSlip = 0;
    this.rpmNorm = 0.09;
    this.gear = 'N';
    this.surface = 'asphalt';
    this.headlightsOn = false;
    this.isBraking = false;
    this.isReversing = false;
    this.stopHoldTimer = 0;

    // Suspension bounce visuals
    this.suspPitch = 0;
    this.suspRoll = 0;
    this.suspBounce = 0;
    this.suspVel = 0;
    this.time = 0;
    this.accumulator = 0;
    this.lastDashUpdate = 0;
  }

  setHeadlights(on) {
    this.headlightsOn = Boolean(on);
    const { headRig, headMat } = this.rig;
    const intensity = this.headlightsOn ? 92 : 0;
    for (const s of headRig.spotLights) s.intensity = intensity;
    if (headRig.roadBounce) headRig.roadBounce.intensity = this.headlightsOn ? 22 : 0;
    headRig.coneMat.opacity = this.headlightsOn ? 0.22 : 0.0;
    headMat.emissiveIntensity = this.headlightsOn ? 4.4 : 0.7;
  }

  placeAt({ x, y = 0.12, z, yaw = 0 }) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.yawRate = 0;
    this.pitch = 0;
    this.steerAngle = 0;
    this.steerNormalized = 0;
    this.forwardSpeed = 0;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.stopHoldTimer = 0;
    this.gear = 'N';
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(0, this.yaw, 0, 'YXZ');
  }

  switchVehicle(newId) {
    if (!VEHICLES[newId]) return this.spec;
    return this.spec;
  }

  // Exact progressive acceleration curve matched to real heavy sedan feel:
  // 0->25 km/h (~1.5s), 25->60 km/h (~3.5s), 60->100 km/h (~6.0s)
  _computeForwardAccel(absSpeedKmh, isOffroad) {
    let a;
    if (absSpeedKmh < 25) a = 4.65;
    else if (absSpeedKmh < 60) a = 2.82;
    else if (absSpeedKmh < 100) a = 1.88;
    else if (absSpeedKmh < 160) a = 1.25;
    else a = 0.72;
    if (isOffroad) a *= 0.74;
    return a;
  }

  _stepPhysics(dt, input, mapApi, trafficApi) {
    this.time += dt;
    const sp = this.spec;

    const surfInfo = mapApi.sampleSurfaceAt(this.pos.x, this.pos.z, this.pos.y);
    this.surface = surfInfo.surface;
    const isOffroad = surfInfo.surface !== 'asphalt' && surfInfo.surface !== 'bridge';

    // Basis vectors for current heading
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    // Terrain / bridge slope pitch
    const probeAhead = mapApi.sampleSurfaceAt(this.pos.x + fwdX * 2.4, this.pos.z + fwdZ * 2.4, this.pos.y);
    const probeBehind = mapApi.sampleSurfaceAt(this.pos.x - fwdX * 2.4, this.pos.z - fwdZ * 2.4, this.pos.y);
    const targetPitch = Math.atan2(probeAhead.height - probeBehind.height, 4.8);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 10);

    // Velocity decomposition
    let vFwd = this.vel.x * fwdX + this.vel.z * fwdZ;
    let vLat = this.vel.x * rightX + this.vel.z * rightZ;
    const absKmh = Math.abs(vFwd) * 3.6;

    // Progressive throttle, natural coasting, smooth braking, and gated reverse
    const gas = input.throttle ? 1 : 0;
    const brake = input.brake ? 1 : 0;
    this.isBraking = false;
    this.isReversing = false;

    const maxMs = (sp.maxSpeedKmh / 3.6) * (isOffroad ? 0.65 : 1.0);
    const revMaxMs = sp.maxReverseKmh / 3.6;
    let accelCmd = 0;

    if (gas > 0) {
      this.stopHoldTimer = 0;
      if (vFwd < -0.3) {
        accelCmd = 8.6; // Braking out of reverse
        this.isBraking = true;
      } else {
        accelCmd = this._computeForwardAccel(absKmh, isOffroad);
      }
    } else if (brake > 0) {
      if (vFwd > 0.42) {
        accelCmd = -8.4; // Smooth controlled service brake
        this.isBraking = true;
        this.stopHoldTimer = 0;
      } else if (absKmh < 1.5 && this.stopHoldTimer < 0.25) {
        // Brief pause at standstill before engaging Reverse
        vFwd = 0;
        accelCmd = 0;
        this.isBraking = true;
        this.stopHoldTimer += dt;
      } else {
        accelCmd = -2.4;
        this.isReversing = true;
      }
    } else {
      this.stopHoldTimer = 0;
      // Natural engine braking + aerodynamic/rolling resistance
      if (Math.abs(vFwd) < 0.14) {
        vFwd = 0;
      } else {
        const rolling = isOffroad ? 2.4 : 1.15;
        const aero = 0.0014 * vFwd * Math.abs(vFwd);
        accelCmd = -Math.sign(vFwd) * rolling - aero;
      }
    }

    if (surfInfo.surface === 'water') {
      accelCmd -= Math.sign(vFwd) * Math.min(Math.abs(vFwd) * 1.6, 5.5);
    }

    vFwd = THREE.MathUtils.clamp(vFwd + accelCmd * dt, -revMaxMs, maxMs);

    // Weighted steering interpolation (~0.35s lerp to full lock, auto-centers smoothly)
    const steerInput = THREE.MathUtils.clamp(input.steer || 0, -1, 1);
    const steerRate = Math.abs(steerInput) > Math.abs(this.steerNormalized) ? 2.9 : 3.6;
    this.steerNormalized += (steerInput - this.steerNormalized) * Math.min(1, dt * steerRate);

    // Inverse speed-sensitive steering angle curve (calm, planted at highway speed)
    const speedT = Math.min(1, absKmh / 110);
    const maxSteer = THREE.MathUtils.lerp(sp.maxSteerLowSpeed, sp.maxSteerHighSpeed, Math.pow(speedT, 0.72));
    this.steerAngle = this.steerNormalized * maxSteer;

    // Bicycle yaw kinematics + heavy angular damping so it NEVER spins wildly
    const rawYawRate = (vFwd / sp.wheelbase) * Math.tan(this.steerAngle);
    const maxYawRate = THREE.MathUtils.lerp(1.45, 0.62, speedT);
    const targetYawRate = THREE.MathUtils.clamp(rawYawRate, -maxYawRate, maxYawRate);
    this.yawRate += (targetYawRate - this.yawRate) * Math.min(1, dt * 6.5);
    if (Math.abs(vFwd) > 0.18) {
      this.yaw += this.yawRate * dt;
    } else {
      this.yawRate *= Math.exp(-10 * dt);
    }

    // Lateral tire grip (high composed stability, gentle corner feel)
    const grip = isOffroad ? 5.2 : 10.5;
    const prevLat = vLat;
    vLat *= Math.exp(-grip * dt);
    this.lateralSlip = Math.min(1, Math.abs(prevLat) / 9.0);

    // Reconstruct world velocity
    const nFwdX = -Math.sin(this.yaw);
    const nFwdZ = -Math.cos(this.yaw);
    const nRightX = Math.cos(this.yaw);
    const nRightZ = -Math.sin(this.yaw);

    this.vel.x = nFwdX * vFwd + nRightX * vLat;
    this.vel.z = nFwdZ * vFwd + nRightZ * vLat;

    // Integrate position
    const nextX = this.pos.x + this.vel.x * dt;
    const nextZ = this.pos.z + this.vel.z * dt;
    const col = mapApi.resolveCollisions(nextX, nextZ, this.pos.y, 1.7);
    if (col.hit) {
      this.vel.multiplyScalar(0.55);
      vFwd *= 0.55;
      this.suspVel += 0.65;
    }

    let cx = col.x;
    let cz = col.z;

    // Soft collision response against AI traffic vehicles
    if (trafficApi && trafficApi.resolvePlayerCollision) {
      const tHit = trafficApi.resolvePlayerCollision(cx, cz, this.pos.y, 1.75);
      if (tHit.hit) {
        cx = tHit.x;
        cz = tHit.z;
        this.vel.multiplyScalar(0.62);
        this.suspVel += 0.9;
      }
    }

    this.pos.x = cx;
    this.pos.z = cz;

    const newSurf = mapApi.sampleSurfaceAt(this.pos.x, this.pos.z, this.pos.y);
    this.pos.y += (newSurf.height - this.pos.y) * Math.min(1, dt * 16);

    this.forwardSpeed = vFwd;
    this.speedMs = Math.hypot(this.vel.x, this.vel.z);
    this.speedKmh = this.speedMs * 3.6;

    // Gear & realistic RPM indicator
    if (vFwd < -0.25) {
      this.gear = 'R';
      this.rpmNorm = Math.min(0.82, Math.abs(vFwd) / revMaxMs);
    } else if (this.speedKmh < 1.0 && gas === 0) {
      this.gear = 'N';
      this.rpmNorm = 0.08 + Math.sin(this.time * 16) * 0.01;
    } else {
      this.gear = 'D';
      const gearRatio = (this.speedKmh / sp.maxSpeedKmh) * 6.0;
      this.rpmNorm = Math.min(0.98, 0.2 + (gearRatio % 1) * 0.68 + (gas > 0 ? 0.1 : -0.08));
    }

    // Weighty chassis squat / dive / body roll
    const targetSuspPitch = THREE.MathUtils.clamp(-accelCmd * 0.0032, -sp.pitchGain, sp.pitchGain);
    const targetSuspRoll = THREE.MathUtils.clamp(this.yawRate * vFwd * 0.0042, -sp.bodyRollGain, sp.bodyRollGain);
    this.suspPitch += (targetSuspPitch - this.suspPitch) * Math.min(1, dt * 8);
    this.suspRoll += (targetSuspRoll - this.suspRoll) * Math.min(1, dt * 7);

    if (isOffroad && this.speedMs > 2) {
      const bump = Math.sin(this.time * 16 + this.pos.x * 0.35) * Math.cos(this.time * 10 + this.pos.z * 0.35);
      this.suspVel += bump * sp.suspensionTravel * 6.5 * dt;
    }
    this.suspVel += -this.suspBounce * 46 * dt;
    this.suspVel *= Math.exp(-8.5 * dt);
    this.suspBounce = THREE.MathUtils.clamp(this.suspBounce + this.suspVel * dt, -sp.suspensionTravel, sp.suspensionTravel);

    this.wheelSpin -= (vFwd / sp.wheelRadius) * dt;
  }

  update(dt, input, mapApi, trafficApi = null) {
    // Fixed 60Hz sub-stepping accumulator
    this.accumulator += Math.min(0.08, Math.max(0, dt));
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 5) {
      this._stepPhysics(FIXED_DT, input, mapApi, trafficApi);
      this.accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === 0 && dt > 0) {
      this._stepPhysics(dt, input, mapApi, trafficApi);
    }

    // Apply transforms to vehicle rig
    this.rig.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.rig.root.rotation.order = 'YXZ';
    this.rig.root.rotation.y = this.yaw;
    this.rig.root.rotation.x = this.pitch;
    this.rig.root.rotation.z = 0;

    this.rig.body.position.y = this.suspBounce;
    this.rig.body.rotation.x = this.suspPitch;
    this.rig.body.rotation.z = this.suspRoll;

    for (const w of this.rig.wheels) w.rotation.x = this.wheelSpin;
    for (const fp of this.rig.frontPivots) fp.rotation.y = this.steerAngle * 1.15;
    this.rig.steeringWheel.rotation.z = -this.steerNormalized * 1.9;

    const brakeGlow = this.isBraking || this.isReversing ? 5.0 : this.headlightsOn ? 1.65 : 0.65;
    this.rig.tailMat.emissiveIntensity = brakeGlow;

    if (this.time - this.lastDashUpdate > 0.08) {
      updateDashboard(this.rig.dash, this.speedKmh, this.rpmNorm, this.rig.dashBrand, this.rig.dashAccent);
      this.lastDashUpdate = this.time;
    }

    return {
      speedKmh: this.speedKmh,
      rpmNorm: this.rpmNorm,
      gear: this.gear,
      surface: this.surface,
      offroad: this.surface !== 'asphalt' && this.surface !== 'bridge',
      slip: this.lateralSlip,
      braking: this.isBraking,
      throttle: input.throttle ? 1 : 0,
      steerNorm: this.steerNormalized,
    };
  }
}
