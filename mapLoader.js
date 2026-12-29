import * as THREE from 'three';

// Origin centered precisely on the Anand Nagar town node in anandnagar_map.geojson
export const ORIGIN_LON = 83.27474;
export const ORIGIN_LAT = 27.10265;
const M_PER_LAT = 111320.0;
const M_PER_LON = 111320.0 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

export const BRIDGE_HEIGHT = 6.2;
const RAMP_LENGTH = 185.0;

/** Project WGS84 [lon, lat] into local 3D meters (East=+X, North=-Z). */
export function project(lon, lat) {
  return {
    x: (lon - ORIGIN_LON) * M_PER_LON,
    z: -(lat - ORIGIN_LAT) * M_PER_LAT,
  };
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function dist2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

function pointToSegDist2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  let t = 0;
  if (lenSq > 1e-6) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  }
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return {
    dist: Math.hypot(px - cx, pz - cz),
    cx,
    cz,
    t,
  };
}

function pointInPolygon(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x, zi = ring[i].z;
    const xj = ring[j].x, zj = ring[j].z;
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonBounds(ring) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of ring) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { minX, maxX, minZ, maxZ };
}

function polygonCenter(ring) {
  let sx = 0, sz = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    sx += ring[i].x;
    sz += ring[i].z;
  }
  return { x: sx / n, z: sz / n };
}

function smoothCos(t) {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 * (1 - Math.cos(Math.PI * c));
}

// ==================== PROCEDURAL PBR TEXTURES ====================

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureRepeatTex(canvas, srgb = true, rx = 1, ry = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTextures({ lanes = 2, oneway = false }) {
  const w = 512, h = 512;
  const col = makeCanvas(w, h);
  const ctx = col.getContext('2d');
  const rng = seededRand(lanes * 97 + (oneway ? 13 : 31));

  // Base dark asphalt
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, w, h);

  // Subtle aggregate grain noise
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const px = ((i / 4) % w) / w;
    // Slight darker tire wear tracks
    const wear =
      Math.exp(-Math.pow((px - 0.28) / 0.08, 2)) +
      Math.exp(-Math.pow((px - 0.72) / 0.08, 2));
    const grain = (rng() - 0.5) * 26;
    const base = 39 - wear * 10 + grain;
    d[i] = Math.max(12, Math.min(90, base));
    d[i + 1] = Math.max(14, Math.min(94, base + 2));
    d[i + 2] = Math.max(17, Math.min(98, base + 5));
  }
  ctx.putImageData(img, 0, 0);

  // Concrete shoulder strips on outer edges (subtle tint)
  ctx.fillStyle = '#484d52';
  ctx.fillRect(0, 0, 18, h);
  ctx.fillRect(w - 18, 0, 18, h);

  // Solid white outer edge lines
  ctx.fillStyle = 'rgba(235, 240, 245, 0.88)';
  ctx.fillRect(28, 0, 10, h);
  ctx.fillRect(w - 38, 0, 10, h);

  // Center lane marking
  if (oneway) {
    // Dashed white lane divider
    ctx.fillStyle = 'rgba(240, 244, 248, 0.9)';
    for (let y = 0; y < h; y += 128) {
      ctx.fillRect(w / 2 - 5, y + 18, 10, 68);
    }
  } else if (lanes >= 2) {
    // Double subtle amber or single dashed white centerline
    ctx.fillStyle = 'rgba(244, 198, 72, 0.88)';
    for (let y = 0; y < h; y += 128) {
      ctx.fillRect(w / 2 - 5, y + 14, 10, 74);
    }
  }

  // Roughness map (dry vs wet puddle contrast)
  const roughDry = makeCanvas(w, h);
  const rd = roughDry.getContext('2d');
  rd.fillStyle = '#c8c8c8';
  rd.fillRect(0, 0, w, h);
  for (let i = 0; i < 650; i++) {
    const v = 175 + Math.floor(rng() * 65);
    rd.fillStyle = `rgb(${v},${v},${v})`;
    rd.fillRect(rng() * w, rng() * h, 4 + rng() * 14, 8 + rng() * 24);
  }

  const roughWet = makeCanvas(w, h);
  const rw = roughWet.getContext('2d');
  rw.fillStyle = '#404040';
  rw.fillRect(0, 0, w, h);
  for (let i = 0; i < 38; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const rad = 24 + rng() * 68;
    const g = rw.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, 'rgba(18,18,18,0.9)');
    g.addColorStop(1, 'rgba(105,105,105,0)');
    rw.fillStyle = g;
    rw.beginPath();
    rw.arc(px, py, rad, 0, Math.PI * 2);
    rw.fill();
  }

  return {
    map: configureRepeatTex(col, true, 1, 1),
    roughDry: configureRepeatTex(roughDry, false, 1, 1),
    roughWet: configureRepeatTex(roughWet, false, 1, 1),
  };
}

function createTerrainTexture() {
  const s = 512;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(404);

  ctx.fillStyle = '#5d6b41';
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 2600; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 6 + rng() * 28;
    const tone = rng();
    if (tone < 0.35) ctx.fillStyle = 'rgba(104, 114, 62, 0.22)';
    else if (tone < 0.7) ctx.fillStyle = 'rgba(79, 98, 52, 0.22)';
    else ctx.fillStyle = 'rgba(128, 108, 72, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureRepeatTex(c, true, 240, 240);
}

function createResidentialGroundTexture() {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(777);
  ctx.fillStyle = '#8b7b66';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    const tone = rng();
    ctx.fillStyle = tone < 0.5 ? 'rgba(116,102,82,0.32)' : 'rgba(155,140,118,0.22)';
    ctx.fillRect(rng() * s, rng() * s, 8 + rng() * 22, 8 + rng() * 22);
  }
  return configureRepeatTex(c, true, 0.03, 0.03);
}

function createSoilTexture() {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(909);
  ctx.fillStyle = '#5e4933';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(65,48,30,0.45)' : 'rgba(112,86,58,0.35)';
    ctx.fillRect(0, y, s, 4);
  }
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = `rgba(${70 + rng() * 40},${52 + rng() * 30},${34 + rng() * 20},0.28)`;
    ctx.fillRect(rng() * s, rng() * s, 4, 4);
  }
  return configureRepeatTex(c, true, 0.08, 0.08);
}

function createBuildingFacadeTextures(seed, baseColor, accentColor) {
  const w = 256, h = 256;
  const col = makeCanvas(w, h);
  const ctx = col.getContext('2d');
  const emi = makeCanvas(w, h);
  const ect = emi.getContext('2d');
  const rng = seededRand(seed);

  // Wall plaster/brick base
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical weathering & horizontal plaster streaks
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(rng() * w, rng() * h, 6 + rng() * 22, 6 + rng() * 26);
  }

  // Indian building exposed brick band / trim
  ect.fillStyle = '#000000';
  ect.fillRect(0, 0, w, h);

  const floors = 4;
  const cols = 4;
  const fh = h / floors;
  const cw = w / cols;

  for (let r = 0; r < floors; r++) {
    // Concrete floor slab ledge
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, r * fh, w, 6);

    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 14;
      const wy = r * fh + 16;
      const ww = cw - 28;
      const wh = fh - 26;

      // Window recess frame
      ctx.fillStyle = '#26313c';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Glass gradient
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, '#3a4f63');
      g.addColorStop(1, '#182430');
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);

      // Mullion cross
      ctx.fillStyle = 'rgba(210,218,225,0.45)';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + wh * 0.55, ww, 2);

      // Emissive window mask for Night mode
      if (rng() > 0.28) {
        const warm = rng() > 0.25;
        ect.fillStyle = warm ? (rng() > 0.5 ? '#ffca6b' : '#ffa447') : '#d7ebff';
        ect.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  return {
    map: configureRepeatTex(col, true, 0.08, 0.08),
    emissiveMap: configureRepeatTex(emi, true, 0.08, 0.08),
  };
}

function createWaterNormalTexture() {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const u = (x / s) * Math.PI * 2;
      const v = (y / s) * Math.PI * 2;
      const nx =
        Math.cos(u * 4 + v * 2) * 0.22 +
        Math.cos(u * 7 - v * 5) * 0.14 +
        Math.sin(u * 11 + v * 3) * 0.07;
      const ny =
        Math.sin(u * 3 - v * 5) * 0.22 +
        Math.sin(u * 6 + v * 8) * 0.13 +
        Math.cos(u * 9 - v * 4) * 0.07;
      const idx = (y * s + x) * 4;
      d[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = 242;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureRepeatTex(c, false, 1, 1);
}

function createBarkTexture() {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(505);
  ctx.fillStyle = '#4e3b2b';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(42,29,18,0.6)' : 'rgba(105,84,64,0.35)';
    ctx.fillRect(rng() * s, rng() * s, 2 + rng() * 5, 16 + rng() * 44);
  }
  return configureRepeatTex(c, true, 1, 2);
}

function createSignTexture(titleTop, lines, badgeText = 'NH-24') {
  const w = 1024, h = 384;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  // Official NHAI reflective emerald green background
  ctx.fillStyle = '#076a3b';
  ctx.fillRect(0, 0, w, h);

  // Outer white reflective border
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // NH Shield box (top-left, compatible with older WebViews without roundRect)
  if (badgeText) {
    ctx.fillStyle = '#facc15';
    const sx = 48, sy = 46, sw = 170, sh = 74, sr = 14;
    ctx.beginPath();
    ctx.moveTo(sx + sr, sy);
    ctx.lineTo(sx + sw - sr, sy);
    ctx.quadraticCurveTo(sx + sw, sy, sx + sw, sy + sr);
    ctx.lineTo(sx + sw, sy + sh - sr);
    ctx.quadraticCurveTo(sx + sw, sy + sh, sx + sw - sr, sy + sh);
    ctx.lineTo(sx + sr, sy + sh);
    ctx.quadraticCurveTo(sx, sy + sh, sx, sy + sh - sr);
    ctx.lineTo(sx, sy + sr);
    ctx.quadraticCurveTo(sx, sy, sx + sr, sy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 40px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 133, 84);
  }

  // Title header
  ctx.fillStyle = '#fde047';
  ctx.font = '700 46px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleTop, badgeText ? 248 : 54, 84);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(48, 140, w - 96, 4);

  // Destination rows
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 54px "Chakra Petch", sans-serif';
  const rowStep = lines.length === 1 ? 0 : 92;
  const startY = lines.length === 1 ? 245 : 210;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 58, startY + idx * rowStep);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ==================== GEOMETRY HELPERS ====================

function subdividePolyline(pts, maxStep = 14) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = dist2D(a.x, a.z, b.x, b.z);
    const steps = Math.max(1, Math.ceil(len / maxStep));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push({
        x: a.x + (b.x - a.x) * t,
        y: (a.y || 0) + ((b.y || 0) - (a.y || 0)) * t,
        z: a.z + (b.z - a.z) * t,
      });
    }
  }
  const last = pts[pts.length - 1];
  out.push({ x: last.x, y: last.y || 0, z: last.z });
  return out;
}

function buildRoadRibbonGeometry(points, width, shoulderExtra = 2.0) {
  const n = points.length;
  const halfW = width * 0.5;
  const fullW = halfW + shoulderExtra;

  // Compute smoothed tangent & right vectors
  const rights = [];
  const arcLen = [0];
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      arcLen.push(arcLen[i - 1] + dist2D(points[i - 1].x, points[i - 1].z, points[i].x, points[i].z));
    }
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    // Right-hand perpendicular vector in XZ plane
    rights.push({ x: -tz, z: tx });
  }

  // Build road asphalt ribbon
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < n; i++) {
    const p = points[i];
    const r = rights[i];
    const v = arcLen[i] / 18.0;

    positions.push(p.x - r.x * halfW, p.y, p.z - r.z * halfW);
    positions.push(p.x + r.x * halfW, p.y, p.z + r.z * halfW);
    uvs.push(0, v, 1, v);

    if (i < n - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // Counter-clockwise winding viewed from +Y so face normals point UP
      indices.push(a, b, c, b, d, c);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();

  // Build slightly lower/wider concrete shoulder deck
  const sPos = [];
  const sIdx = [];
  const sUv = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const r = rights[i];
    const v = arcLen[i] / 12.0;
    const sy = p.y - 0.04;
    sPos.push(p.x - r.x * fullW, sy, p.z - r.z * fullW);
    sPos.push(p.x + r.x * fullW, sy, p.z + r.z * fullW);
    sUv.push(0, v, 1, v);
    if (i < n - 1) {
      const a = i * 2;
      sIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const shoulderGeo = new THREE.BufferGeometry();
  shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  shoulderGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  shoulderGeo.setIndex(sIdx);
  shoulderGeo.computeVertexNormals();

  return { roadGeo, shoulderGeo, rights, arcLen };
}

function buildBridgeStructureGeometry(points, rights, width) {
  const halfW = width * 0.5 + 1.1;
  const parapetH = 1.05;
  const parapetT = 0.45;
  const girderD = 1.05;

  const parapetPos = [];
  const parapetIdx = [];
  const girderPos = [];
  const girderIdx = [];

  const pushBoxStrip = (arrPos, arrIdx, i, sideSign, xIn, xOut, yBot, yTop) => {
    const p0 = points[i];
    const r0 = rights[i];
    const bIdx = arrPos.length / 3;
    const p1 = points[i + 1];
    const r1 = rights[i + 1];

    const ax = p0.x + r0.x * sideSign * xIn;
    const az = p0.z + r0.z * sideSign * xIn;
    const bx = p0.x + r0.x * sideSign * xOut;
    const bz = p0.z + r0.z * sideSign * xOut;
    const cx = p1.x + r1.x * sideSign * xIn;
    const cz = p1.z + r1.z * sideSign * xIn;
    const dx = p1.x + r1.x * sideSign * xOut;
    const dz = p1.z + r1.z * sideSign * xOut;

    const y0b = p0.y + yBot;
    const y0t = p0.y + yTop;
    const y1b = p1.y + yBot;
    const y1t = p1.y + yTop;

    // 8 vertices (inner-bot, outer-bot, inner-top, outer-top for start & end)
    arrPos.push(
      ax, y0b, az, bx, y0b, bz, ax, y0t, az, bx, y0t, bz,
      cx, y1b, cz, dx, y1b, dz, cx, y1t, cz, dx, y1t, dz
    );
    // Top face
    arrIdx.push(bIdx + 2, bIdx + 6, bIdx + 3, bIdx + 3, bIdx + 6, bIdx + 7);
    // Inner face
    arrIdx.push(bIdx + 0, bIdx + 2, bIdx + 4, bIdx + 4, bIdx + 2, bIdx + 6);
    // Outer face
    arrIdx.push(bIdx + 1, bIdx + 5, bIdx + 3, bIdx + 3, bIdx + 5, bIdx + 7);
    // Bottom face
    arrIdx.push(bIdx + 0, bIdx + 4, bIdx + 1, bIdx + 1, bIdx + 4, bIdx + 5);
  };

  for (let i = 0; i < points.length - 1; i++) {
    // Only add elevated side jersey walls where elevated > 0.35m
    const avgY = 0.5 * (points[i].y + points[i + 1].y);
    if (avgY > 0.35) {
      pushBoxStrip(parapetPos, parapetIdx, i, -1, halfW - parapetT, halfW, -0.1, parapetH);
      pushBoxStrip(parapetPos, parapetIdx, i, 1, halfW - parapetT, halfW, -0.1, parapetH);
    }
    if (avgY > 1.2) {
      // Underside box girder spanning across deck
      pushBoxStrip(girderPos, girderIdx, i, 1, -halfW, halfW, -girderD, -0.04);
    }
  }

  const parapetGeo = new THREE.BufferGeometry();
  parapetGeo.setAttribute('position', new THREE.Float32BufferAttribute(parapetPos, 3));
  parapetGeo.setIndex(parapetIdx);
  parapetGeo.computeVertexNormals();

  const girderGeo = new THREE.BufferGeometry();
  girderGeo.setAttribute('position', new THREE.Float32BufferAttribute(girderPos, 3));
  girderGeo.setIndex(girderIdx);
  girderGeo.computeVertexNormals();

  return { parapetGeo, girderGeo };
}

function buildPolygonShape(ring) {
  const shape = new THREE.Shape();
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    // Note: Shape is in (X, Y); when rotated -PI/2 around X, shape.y maps to -world.z
    if (i === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  }
  shape.closePath();
  return shape;
}

// ==================== MAIN MAP LOADER ====================

export async function loadAnandNagarMap(scene, geojsonUrl = './anandnagar_map.geojson') {
  const res = await fetch(geojsonUrl);
  if (!res.ok) throw new Error(`Failed to load ${geojsonUrl}: HTTP ${res.status}`);
  const geojson = await res.json();

  const mapGroup = new THREE.Group();
  mapGroup.name = 'AnandNagarRealMap';
  scene.add(mapGroup);

  // Materials to update dynamically on Time/Weather/Quality changes
  const roadMaterials = [];
  const asphaltTexSets = {
    trunkOne: createAsphaltTextures({ lanes: 2, oneway: true }),
    trunkTwo: createAsphaltTextures({ lanes: 2, oneway: false }),
    primary: createAsphaltTextures({ lanes: 2, oneway: false }),
    secondary: createAsphaltTextures({ lanes: 1, oneway: false }),
  };

  const makeRoadMat = (texSet) => {
    const mat = new THREE.MeshStandardMaterial({
      map: texSet.map,
      roughnessMap: texSet.roughDry,
      roughness: 0.88,
      metalness: 0.08,
      envMapIntensity: 0.55,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    mat.userData.texSet = texSet;
    roadMaterials.push(mat);
    return mat;
  };

  const roadMatMap = {
    trunkOne: makeRoadMat(asphaltTexSets.trunkOne),
    trunkTwo: makeRoadMat(asphaltTexSets.trunkTwo),
    primary: makeRoadMat(asphaltTexSets.primary),
    secondary: makeRoadMat(asphaltTexSets.secondary),
  };

  const shoulderMat = new THREE.MeshStandardMaterial({
    color: 0x8b867d,
    roughness: 0.96,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xc2bcb0,
    roughness: 0.86,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.42,
    metalness: 0.72,
  });

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: new THREE.Color(0xffb347),
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });

  // Base terrain blending far into FogExp2 horizon
  const terrainTex = createTerrainTexture();
  const terrainGeo = new THREE.PlaneGeometry(42000, 42000, 1, 1);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: 0.98,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.position.y = 0;
  mapGroup.add(terrainMesh);

  // Buckets for features
  const highwayFeatures = [];
  const bridgeFeatures = [];
  const buildingFeatures = [];
  const residentialPolys = [];
  const farmlandPolys = [];
  const woodPolys = [];
  const waterPolys = [];
  const levelCrossings = [];
  const tollBooths = [];
  const townNodes = [];

  for (const feat of geojson.features || []) {
    const g = feat.geometry;
    const p = feat.properties || {};
    if (!g || !g.coordinates) continue;

    if (g.type === 'LineString' && p.highway) {
      const rawPts = g.coordinates.map(([lon, lat]) => ({ ...project(lon, lat), y: 0 }));
      const rec = { id: p['@id'] || '', props: p, rawPts };
      highwayFeatures.push(rec);
      if (p.bridge === 'yes') bridgeFeatures.push(rec);
    } else if (g.type === 'Polygon') {
      const outer = g.coordinates[0].map(([lon, lat]) => project(lon, lat));
      if (p.building) buildingFeatures.push({ id: p['@id'] || '', props: p, ring: outer });
      else if (p.landuse === 'farmland') farmlandPolys.push({ id: p['@id'] || '', props: p, ring: outer });
      else if (p.landuse === 'residential') residentialPolys.push({ id: p['@id'] || '', props: p, ring: outer });
      else if (p.landuse === 'forest' || p.natural === 'wood') woodPolys.push({ id: p['@id'] || '', props: p, ring: outer });
      else if (p.natural === 'water') waterPolys.push({ id: p['@id'] || '', props: p, ring: outer });
    } else if (g.type === 'Point') {
      const pt = project(g.coordinates[0], g.coordinates[1]);
      if (p.railway === 'level_crossing') levelCrossings.push({ ...pt, props: p });
      else if (p.barrier === 'toll_booth') tollBooths.push({ ...pt, props: p });
      else if (p.name && (p.place === 'town' || p.place === 'village')) townNodes.push({ ...pt, name: p.name, place: p.place });
    }
  }

  // Collect exact bridge endpoints so connected trunk segments ramp smoothly to BRIDGE_HEIGHT
  const bridgeEnds = [];
  for (const b of bridgeFeatures) {
    bridgeEnds.push(b.rawPts[0], b.rawPts[b.rawPts.length - 1]);
  }

  const nearBridgeEnd = (pt) => {
    for (const be of bridgeEnds) {
      if (dist2D(pt.x, pt.z, be.x, be.z) < 6.0) return true;
    }
    return false;
  };

  // Precompute road segments for spatial physics queries & mini-map rendering
  const roadSegments = [];
  const miniMapRoads = [];
  const underpassTrunkPts = [];

  for (const hw of highwayFeatures) {
    const p = hw.props;
    const isBridge = p.bridge === 'yes';
    const isOneWay = p.oneway === 'yes';
    const isTrunk = p.highway === 'trunk';
    const isPrimary = p.highway === 'primary';
    const width = isTrunk ? (isOneWay ? 9.6 : 11.4) : isPrimary ? 9.0 : 6.8;
    const baseLift = isTrunk ? 0.12 : isPrimary ? 0.08 : 0.05;

    let pts = hw.rawPts.map((pt) => ({ ...pt, y: isBridge ? BRIDGE_HEIGHT : baseLift }));

    // Smooth cosine approach ramps on trunk segments connecting directly to bridges
    let hasRamp = false;
    if (!isBridge && isTrunk) {
      const startAtBridge = nearBridgeEnd(pts[0]);
      const endAtBridge = nearBridgeEnd(pts[pts.length - 1]);
      if (startAtBridge || endAtBridge) {
        hasRamp = true;
        pts = subdividePolyline(pts, 10);
        // Compute cumulative distance from start & end
        const fromStart = [0];
        for (let i = 1; i < pts.length; i++) {
          fromStart.push(fromStart[i - 1] + dist2D(pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z));
        }
        const total = fromStart[fromStart.length - 1];
        for (let i = 0; i < pts.length; i++) {
          let h = baseLift;
          if (startAtBridge && fromStart[i] < RAMP_LENGTH) {
            const t = 1 - fromStart[i] / RAMP_LENGTH;
            h = Math.max(h, baseLift + (BRIDGE_HEIGHT - baseLift) * smoothCos(t));
          }
          if (endAtBridge && total - fromStart[i] < RAMP_LENGTH) {
            const t = 1 - (total - fromStart[i]) / RAMP_LENGTH;
            h = Math.max(h, baseLift + (BRIDGE_HEIGHT - baseLift) * smoothCos(t));
          }
          pts[i].y = h;
        }
      } else {
        pts = subdividePolyline(pts, 40);
        if (p.ref === 'NH730') underpassTrunkPts.push(pts);
      }
    } else if (isBridge) {
      pts = subdividePolyline(pts, 10);
      pts.forEach((pt) => { pt.y = BRIDGE_HEIGHT; });
    }

    const matKey = isTrunk ? (isOneWay ? 'trunkOne' : 'trunkTwo') : isPrimary ? 'primary' : 'secondary';
    const { roadGeo, shoulderGeo, rights } = buildRoadRibbonGeometry(pts, width, isBridge ? 1.1 : 1.7);

    const roadMesh = new THREE.Mesh(roadGeo, roadMatMap[matKey]);
    roadMesh.receiveShadow = true;
    roadMesh.castShadow = isBridge || hasRamp;
    mapGroup.add(roadMesh);

    const shoulderMesh = new THREE.Mesh(shoulderGeo, isBridge || hasRamp ? concreteMat : shoulderMat);
    shoulderMesh.receiveShadow = true;
    shoulderMesh.castShadow = isBridge;
    mapGroup.add(shoulderMesh);

    // Bridge & ramp side walls, girder, piers & lamps
    if (isBridge || hasRamp) {
      const { parapetGeo, girderGeo } = buildBridgeStructureGeometry(pts, rights, width);
      const parapetMesh = new THREE.Mesh(parapetGeo, concreteMat);
      parapetMesh.castShadow = true;
      parapetMesh.receiveShadow = true;
      mapGroup.add(parapetMesh);

      if (girderGeo.attributes.position.count > 0) {
        const girderMesh = new THREE.Mesh(girderGeo, concreteMat);
        girderMesh.castShadow = true;
        girderMesh.receiveShadow = true;
        mapGroup.add(girderMesh);
      }

      // Add concrete piers & lamp posts strictly on elevated bridge sections
      if (isBridge) {
        const pierGeo = new THREE.CylinderGeometry(0.85, 1.05, BRIDGE_HEIGHT - 0.8, 12);
        const capGeo = new THREE.BoxGeometry(width + 1.4, 0.9, 2.2);
        const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.2, 6);
        const armGeo = new THREE.BoxGeometry(1.5, 0.1, 0.14);
        const bulbGeo = new THREE.BoxGeometry(0.5, 0.12, 0.24);

        const pierIndices = [0, Math.floor(pts.length * 0.25), Math.floor(pts.length * 0.72), pts.length - 1];
        for (const pi of pierIndices) {
          const pt = pts[pi];
          const rt = rights[pi];
          // Check distance from NH-730 passing underneath so piers never block the road!
          let tooClose = false;
          for (const uLine of underpassTrunkPts) {
            for (let k = 0; k < uLine.length - 1; k++) {
              const info = pointToSegDist2D(pt.x, pt.z, uLine[k].x, uLine[k].z, uLine[k + 1].x, uLine[k + 1].z);
              if (info.dist < 11.5) tooClose = true;
            }
          }
          if (tooClose) continue;

          const angle = Math.atan2(rt.x, rt.z);
          const cap = new THREE.Mesh(capGeo, concreteMat);
          cap.position.set(pt.x, BRIDGE_HEIGHT - 1.15, pt.z);
          cap.rotation.y = angle + Math.PI / 2;
          cap.castShadow = true;
          mapGroup.add(cap);

          for (const off of [-width * 0.34, width * 0.34]) {
            const pier = new THREE.Mesh(pierGeo, concreteMat);
            pier.position.set(pt.x + rt.x * off, (BRIDGE_HEIGHT - 0.8) / 2, pt.z + rt.z * off);
            pier.castShadow = true;
            pier.receiveShadow = true;
            mapGroup.add(pier);
          }
        }

        // Highway bridge LED lamp posts
        for (let i = 1; i < pts.length; i += 4) {
          const pt = pts[i];
          const rt = rights[i];
          const side = isOneWay ? (p['@id'] === 'way/973536974' ? -1 : 1) : 1;
          const baseX = pt.x + rt.x * side * (width * 0.5 + 0.9);
          const baseZ = pt.z + rt.z * side * (width * 0.5 + 0.9);

          const pole = new THREE.Mesh(poleGeo, steelMat);
          pole.position.set(baseX, BRIDGE_HEIGHT + 2.6, baseZ);
          mapGroup.add(pole);

          const arm = new THREE.Mesh(armGeo, steelMat);
          arm.position.set(baseX - rt.x * side * 0.7, BRIDGE_HEIGHT + 5.1, baseZ - rt.z * side * 0.7);
          arm.rotation.y = Math.atan2(-rt.z, rt.x);
          mapGroup.add(arm);

          const bulb = new THREE.Mesh(bulbGeo, lampBulbMat);
          bulb.position.set(baseX - rt.x * side * 1.35, BRIDGE_HEIGHT + 5.02, baseZ - rt.z * side * 1.35);
          bulb.rotation.y = Math.atan2(-rt.z, rt.x);
          mapGroup.add(bulb);
        }
      }
    }

    // Store segments for fast physics lookup
    for (let i = 0; i < pts.length - 1; i++) {
      roadSegments.push({
        ax: pts[i].x,
        ay: pts[i].y,
        az: pts[i].z,
        bx: pts[i + 1].x,
        by: pts[i + 1].y,
        bz: pts[i + 1].z,
        halfW: width * 0.5 + 1.2,
        surface: isBridge ? 'bridge' : 'asphalt',
        isBridge,
        hasRamp,
        highway: p.highway,
        ref: p.ref || '',
      });
    }

    miniMapRoads.push({
      pts: hw.rawPts.map((pt) => ({ x: pt.x, z: pt.z })),
      highway: p.highway,
      isBridge,
      ref: p.ref || '',
    });
  }

  // Build spatial grid index for roadSegments (100m cell buckets)
  const CELL = 100;
  const roadGrid = new Map();
  const keyFor = (cx, cz) => `${cx},${cz}`;
  for (let idx = 0; idx < roadSegments.length; idx++) {
    const s = roadSegments[idx];
    const pad = s.halfW + 4;
    const minCx = Math.floor((Math.min(s.ax, s.bx) - pad) / CELL);
    const maxCx = Math.floor((Math.max(s.ax, s.bx) + pad) / CELL);
    const minCz = Math.floor((Math.min(s.az, s.bz) - pad) / CELL);
    const maxCz = Math.floor((Math.max(s.az, s.bz) + pad) / CELL);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const k = keyFor(cx, cz);
        let bucket = roadGrid.get(k);
        if (!bucket) {
          bucket = [];
          roadGrid.set(k, bucket);
        }
        bucket.push(idx);
      }
    }
  }

  // ==================== NHAI GREEN HIGHWAY SIGNBOARDS ====================
  const signMaterials = [];
  const addOverheadGantry = (x, z, headingRad, span, titleTop, lines, badge = 'NH-24') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = headingRad;

    const pillarH = 7.4;
    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.28, pillarH, 10);
    const leftP = new THREE.Mesh(pillarGeo, steelMat);
    leftP.position.set(-span / 2, pillarH / 2, 0);
    leftP.castShadow = true;
    const rightP = new THREE.Mesh(pillarGeo, steelMat);
    rightP.position.set(span / 2, pillarH / 2, 0);
    rightP.castShadow = true;

    const trussGeo = new THREE.BoxGeometry(span + 0.8, 0.52, 0.52);
    const trussTop = new THREE.Mesh(trussGeo, steelMat);
    trussTop.position.set(0, pillarH - 0.15, 0);
    trussTop.castShadow = true;
    const trussBot = new THREE.Mesh(trussGeo, steelMat);
    trussBot.position.set(0, pillarH - 1.55, 0);

    const signTex = createSignTexture(titleTop, lines, badge);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: signTex,
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.15,
    });
    signMaterials.push(signMat);

    const boardW = Math.min(span - 1.4, 9.6);
    const boardH = 3.2;
    const boardGeo = new THREE.BoxGeometry(boardW, boardH, 0.18);
    const board = new THREE.Mesh(boardGeo, [
      steelMat, steelMat, steelMat, steelMat, signMat, signMat,
    ]);
    board.position.set(0, pillarH - 0.65, 0.35);
    board.castShadow = true;

    g.add(leftP, rightP, trussTop, trussBot, board);
    mapGroup.add(g);
  };

  const addRoadsideSign = (x, z, headingRad, titleTop, lines, badge = 'NH-24') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = headingRad;

    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 4.6, 8);
    const p1 = new THREE.Mesh(postGeo, steelMat);
    p1.position.set(-1.3, 2.3, 0);
    p1.castShadow = true;
    const p2 = new THREE.Mesh(postGeo, steelMat);
    p2.position.set(1.3, 2.3, 0);
    p2.castShadow = true;

    const signTex = createSignTexture(titleTop, lines, badge);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: signTex,
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.15,
    });
    signMaterials.push(signMat);

    const board = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.85, 0.12), [
      steelMat, steelMat, steelMat, steelMat, signMat, signMat,
    ]);
    board.position.set(0, 3.85, 0.1);
    board.castShadow = true;

    g.add(p1, p2, board);
    mapGroup.add(g);
  };

  // Compute exact tangent of NH-24 northbound approaching the flyover (spawn corridor)
  const nh24North = highwayFeatures.find((h) => h.id === 'way/61215427');
  let spawnPoint = { x: 1309, y: 0.12, z: 249.4, yaw: 0 };
  if (nh24North && nh24North.rawPts.length >= 6) {
    const pA = nh24North.rawPts[nh24North.rawPts.length - 6];
    const pB = nh24North.rawPts[nh24North.rawPts.length - 5];
    const pC = nh24North.rawPts[nh24North.rawPts.length - 4];
    const yaw = Math.atan2(-(pB.x - pA.x), -(pB.z - pA.z));
    // Place car ~240m south of bridge on flat straight NH-24 looking right at the gantry & rising flyover!
    spawnPoint = {
      x: pA.x + (pB.x - pA.x) * 0.25,
      y: 0.15,
      z: pA.z + (pB.z - pA.z) * 0.25,
      yaw,
    };

    // Primary overhead NHAI gantry directly ahead of spawn
    const gx = pB.x + (pC.x - pB.x) * 0.1;
    const gz = pB.z + (pC.z - pB.z) * 0.1;
    const gYaw = Math.atan2(-(pC.x - pB.x), -(pC.z - pB.z));
    addOverheadGantry(gx, gz, gYaw, 12.6, 'JUNGAIYA CHAURAHA', [
      '↑  SONAULI / GORAKHPUR   NH-24',
      '←  ANAND NAGAR  •  PHARENDA',
    ], 'NH-24');

    // Roadside confirmation board further left of spawn highway
    const rx = pA.x + (pB.x - pA.x) * 0.72 + Math.cos(yaw) * 6.8;
    const rz = pA.z + (pB.z - pA.z) * 0.72 - Math.sin(yaw) * 6.8;
    addRoadsideSign(rx, rz, yaw, 'PHARENDA', [
      '↑  ANAND NAGAR    2 KM',
      '↑  SONAULI        42 KM',
    ], 'NH-24');
  }

  // NH-730 signboard near Anand Nagar approach
  const nh730West = highwayFeatures.find((h) => h.id === 'way/92299554');
  if (nh730West && nh730West.rawPts.length >= 4) {
    const a = nh730West.rawPts[1];
    const b = nh730West.rawPts[2];
    const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    addOverheadGantry(a.x, a.z, yaw, 13.6, 'ANAND NAGAR', [
      '→  JUNGAIYA CHAURAHA  1.4 KM',
      '↑  SONAULI / GORAKHPUR',
    ], 'NH-730');
  }

  // Roadside signboard on southbound NH-24 returning from north
  const nh24South = highwayFeatures.find((h) => h.id === 'way/973536975');
  if (nh24South && nh24South.rawPts.length >= 5) {
    const a = nh24South.rawPts[4];
    const b = nh24South.rawPts[3];
    const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    addRoadsideSign(a.x - 7.5, a.z, yaw, 'ANAND NAGAR', [
      '↑  JUNGAIYA CHAURAHA',
      '→  PHARENDA',
    ], 'NH-24');
  }

  // ==================== EXACT LEVEL CROSSINGS & TOLL BOOTH ====================
  const crossingStripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const crossingDarkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });
  for (const lc of levelCrossings) {
    const g = new THREE.Group();
    g.position.set(lc.x, 0.14, lc.z);
    for (const side of [-5.8, 5.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 8), steelMat);
      post.position.set(side, 1.6, 0);
      post.castShadow = true;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 0.12), crossingStripeMat);
      bar.position.set(side - Math.sign(side) * 1.4, 1.25, 0);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.17, 0.13), crossingDarkMat);
      tip.position.set(side - Math.sign(side) * 0.7, 1.25, 0);
      g.add(post, bar, tip);
    }
    mapGroup.add(g);
  }

  for (const tb of tollBooths) {
    const g = new THREE.Group();
    g.position.set(tb.x, 0, tb.z);
    g.rotation.y = Math.PI * 0.42;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(20, 1.1, 8), concreteMat);
    canopy.position.set(0, 5.8, 0);
    canopy.castShadow = true;
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.65, 8.3), new THREE.MeshStandardMaterial({ color: 0x0b6e42, roughness: 0.4 }));
    fascia.position.set(0, 6.45, 0);
    g.add(canopy, fascia);
    for (const bx of [-6, 0, 6]) {
      const booth = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.8, 3.2), steelMat);
      booth.position.set(bx, 1.4, 0);
      booth.castShadow = true;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 3.2, 8), concreteMat);
      col.position.set(bx, 4.2, 0);
      g.add(booth, col);
    }
    mapGroup.add(g);
  }

  // ==================== BUILDINGS (EXACT GEOJSON FOOTPRINTS) ====================
  const buildingMaterials = [];
  const facadePalette = [
    createBuildingFacadeTextures(101, '#d8c3a5', '#9e8b76'), // Warm plaster
    createBuildingFacadeTextures(202, '#c87d5f', '#8e5a44'), // Terracotta brick
    createBuildingFacadeTextures(303, '#e2d7c3', '#9d9589'), // Cream stucco
    createBuildingFacadeTextures(404, '#b8b2a6', '#7c7870'), // Concrete commercial
  ];

  for (const texPair of facadePalette) {
    const mat = new THREE.MeshStandardMaterial({
      map: texPair.map,
      emissive: new THREE.Color(0xffb85c),
      emissiveMap: texPair.emissiveMap,
      emissiveIntensity: 0.0,
      roughness: 0.85,
      metalness: 0.05,
    });
    buildingMaterials.push(mat);
  }

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x827d75,
    roughness: 0.94,
    metalness: 0.02,
  });

  const buildingColliders = [];
  const rngB = seededRand(1234);

  for (let i = 0; i < buildingFeatures.length; i++) {
    const b = buildingFeatures[i];
    const p = b.props;
    const levels = parseFloat(p['building:levels']) || 0;
    let height = 5.4 + rngB() * 2.2;
    if (levels > 0) height = levels * 3.55;
    else if (p.building === 'train_station') height = 7.4;
    else if (p.building === 'warehouse') height = 6.6;
    else if (p.building === 'office') height = 10.6;
    else if (p.amenity === 'place_of_worship') height = 7.2;

    const shape = buildPolygonShape(b.ring);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);

    const wallMat = buildingMaterials[i % buildingMaterials.length];
    const mesh = new THREE.Mesh(geo, [roofMat, wallMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);

    // Architectural roof parapet trim / dome detail
    const bounds = polygonBounds(b.ring);
    const center = polygonCenter(b.ring);
    if (p.amenity === 'place_of_worship') {
      const dome = new THREE.Mesh(
        new THREE.ConeGeometry(3.2, 5.2, 8),
        new THREE.MeshStandardMaterial({ color: 0xe68a3e, roughness: 0.65 })
      );
      dome.position.set(center.x, height + 2.6, center.z);
      dome.castShadow = true;
      mapGroup.add(dome);
    }

    // Store tight bounds + ring for accurate vehicle collision push-back
    buildingColliders.push({
      ring: b.ring,
      bounds,
      center,
      height,
      name: p.name || '',
    });
  }

  // ==================== LANDUSE: RESIDENTIAL APRONS (NO FAKE HOUSES) ====================
  const residentialMat = new THREE.MeshStandardMaterial({
    map: createResidentialGroundTexture(),
    roughness: 0.96,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  for (const resPoly of residentialPolys) {
    const shape = buildPolygonShape(resPoly.ring);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, residentialMat);
    mesh.position.y = 0.025;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);
  }

  // ==================== LANDUSE: FARMLAND (READY FOR EXPANDED GEOJSON) ====================
  const soilMat = new THREE.MeshStandardMaterial({
    map: createSoilTexture(),
    roughness: 0.98,
    metalness: 0.0,
  });
  const cropGroup = new THREE.Group();
  mapGroup.add(cropGroup);
  const cropPositions = [];

  for (const farm of farmlandPolys) {
    const shape = buildPolygonShape(farm.ring);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, soilMat);
    mesh.position.y = 0.03;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);

    // Deterministic crop sample points strictly inside farmland polygon
    const b = polygonBounds(farm.ring);
    const step = 7;
    const fRng = seededRand(Math.floor(Math.abs(b.minX + b.minZ)) + 5);
    for (let x = b.minX; x <= b.maxX; x += step) {
      for (let z = b.minZ; z <= b.maxZ; z += step) {
        const px = x + (fRng() - 0.5) * step * 0.7;
        const pz = z + (fRng() - 0.5) * step * 0.7;
        if (pointInPolygon(px, pz, farm.ring)) {
          cropPositions.push({ x: px, z: pz, s: 0.7 + fRng() * 0.7, golden: fRng() > 0.45 });
        }
      }
    }
  }

  let cropInstMesh = null;
  if (cropPositions.length > 0) {
    const tuftGeo = new THREE.ConeGeometry(0.9, 1.5, 5);
    tuftGeo.translate(0, 0.75, 0);
    const tuftMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.0 });
    cropInstMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, cropPositions.length);
    const dummy = new THREE.Object3D();
    const green = new THREE.Color(0x528f32);
    const gold = new THREE.Color(0xd2a83c);
    cropPositions.forEach((cp, idx) => {
      dummy.position.set(cp.x, 0.02, cp.z);
      dummy.rotation.y = (idx * 1.7) % (Math.PI * 2);
      dummy.scale.set(cp.s, cp.s, cp.s);
      dummy.updateMatrix();
      cropInstMesh.setMatrixAt(idx, dummy.matrix);
      cropInstMesh.setColorAt(idx, cp.golden ? gold : green);
    });
    cropInstMesh.instanceMatrix.needsUpdate = true;
    cropGroup.add(cropInstMesh);
  }

  // ==================== NATURAL=WOOD: INSTANCED FOREST TREES ====================
  const treeCandidates = [];
  const tRng = seededRand(2026);
  for (const wood of woodPolys) {
    const b = polygonBounds(wood.ring);
    const step = 30;
    for (let x = b.minX; x <= b.maxX; x += step) {
      for (let z = b.minZ; z <= b.maxZ; z += step) {
        const px = x + (tRng() - 0.5) * step * 0.85;
        const pz = z + (tRng() - 0.5) * step * 0.85;
        if (pointInPolygon(px, pz, wood.ring)) {
          treeCandidates.push({
            x: px,
            z: pz,
            scale: 0.78 + tRng() * 0.72,
            rot: tRng() * Math.PI * 2,
            shade: tRng(),
          });
        }
      }
    }
  }

  let trunkInst = null;
  let canopyLowInst = null;
  let canopyTopInst = null;
  if (treeCandidates.length > 0) {
    const maxTrees = treeCandidates.length;
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 5.2, 7);
    trunkGeo.translate(0, 2.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: createBarkTexture(),
      roughness: 0.96,
    });

    const lowFoliageGeo = new THREE.DodecahedronGeometry(3.5, 1);
    lowFoliageGeo.translate(0, 6.2, 0);
    const topFoliageGeo = new THREE.DodecahedronGeometry(2.5, 1);
    topFoliageGeo.translate(0, 8.6, 0);

    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });

    trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
    canopyLowInst = new THREE.InstancedMesh(lowFoliageGeo, foliageMat, maxTrees);
    canopyTopInst = new THREE.InstancedMesh(topFoliageGeo, foliageMat, maxTrees);

    trunkInst.castShadow = true;
    canopyLowInst.castShadow = true;
    canopyLowInst.receiveShadow = true;
    canopyTopInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const c1 = new THREE.Color(0x2d5a27);
    const c2 = new THREE.Color(0x3f6e2d);
    const c3 = new THREE.Color(0x52762e);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < maxTrees; i++) {
      const tc = treeCandidates[i];
      dummy.position.set(tc.x, 0, tc.z);
      dummy.rotation.set(0, tc.rot, 0);
      dummy.scale.set(tc.scale, tc.scale, tc.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      canopyLowInst.setMatrixAt(i, dummy.matrix);
      canopyTopInst.setMatrixAt(i, dummy.matrix);

      tmpCol.copy(tc.shade < 0.35 ? c1 : tc.shade < 0.72 ? c2 : c3);
      canopyLowInst.setColorAt(i, tmpCol);
      tmpCol.offsetHSL(0.01, 0.03, 0.05);
      canopyTopInst.setColorAt(i, tmpCol);
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    canopyLowInst.instanceMatrix.needsUpdate = true;
    canopyTopInst.instanceMatrix.needsUpdate = true;
    mapGroup.add(trunkInst, canopyLowInst, canopyTopInst);
  }

  // ==================== NATURAL=WATER: ANIMATED RIPPLE PONDS ====================
  const waterNormalTex = createWaterNormalTexture();
  waterNormalTex.repeat.set(0.05, 0.05);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b4e63,
    roughness: 0.14,
    metalness: 0.12,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    normalMap: waterNormalTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    envMapIntensity: 1.4,
  });

  for (const wPoly of waterPolys) {
    const shape = buildPolygonShape(wPoly.ring);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMat);
    mesh.position.y = 0.07;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);
  }

  // ==================== RUNTIME QUERY & ENVIRONMENT API ====================

  function sampleSurfaceAt(x, z, currentY = 0) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    let bestRoad = null;
    let bestDiff = Infinity;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = roadGrid.get(keyFor(cx + dx, cz + dz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const s = roadSegments[bucket[i]];
          const d = pointToSegDist2D(x, z, s.ax, s.az, s.bx, s.bz);
          if (d.dist <= s.halfW) {
            const roadY = s.ay + (s.by - s.ay) * d.t;
            const yDiff = Math.abs(roadY - currentY);
            // Ignore overhead bridge deck when driving directly underneath on NH-730
            if (s.isBridge && currentY < roadY - 2.6) continue;
            // Ignore lower road when cruising on top of elevated bridge
            if (!s.isBridge && !s.hasRamp && currentY > roadY + 2.8) continue;

            if (yDiff < bestDiff || (Math.abs(yDiff - bestDiff) < 0.4 && roadY > (bestRoad?.height ?? -1))) {
              bestDiff = yDiff;
              bestRoad = {
                height: roadY,
                surface: s.surface,
                isBridge: s.isBridge,
                dist: d.dist,
                halfW: s.halfW,
                cx: d.cx,
                cz: d.cz,
                ax: s.ax,
                az: s.az,
                bx: s.bx,
                bz: s.bz,
                ref: s.ref,
                highway: s.highway,
              };
            }
          }
        }
      }
    }

    if (bestRoad) return bestRoad;

    // Check off-road polygon surfaces
    for (const fp of farmlandPolys) {
      if (pointInPolygon(x, z, fp.ring)) {
        return { height: 0.03, surface: 'farmland', isBridge: false, ref: '' };
      }
    }
    for (const wp of waterPolys) {
      if (pointInPolygon(x, z, wp.ring)) {
        return { height: -0.08, surface: 'water', isBridge: false, ref: '' };
      }
    }
    for (const rp of residentialPolys) {
      if (pointInPolygon(x, z, rp.ring)) {
        return { height: 0.025, surface: 'residential', isBridge: false, ref: '' };
      }
    }
    for (const wd of woodPolys) {
      if (pointInPolygon(x, z, wd.ring)) {
        return { height: 0.0, surface: 'wood', isBridge: false, ref: '' };
      }
    }
    return { height: 0.0, surface: 'grass', isBridge: false, ref: '' };
  }

  function resolveCollisions(x, z, currentY, carRadius = 1.65) {
    let outX = x;
    let outZ = z;
    let hit = false;

    // Building footprint collision push-back
    for (let i = 0; i < buildingColliders.length; i++) {
      const bc = buildingColliders[i];
      const b = bc.bounds;
      if (
        outX < b.minX - carRadius ||
        outX > b.maxX + carRadius ||
        outZ < b.minZ - carRadius ||
        outZ > b.maxZ + carRadius
      ) continue;

      if (pointInPolygon(outX, outZ, bc.ring)) {
        const dx = outX - bc.center.x;
        const dz = outZ - bc.center.z;
        const len = Math.hypot(dx, dz) || 1;
        outX += (dx / len) * (carRadius * 0.9);
        outZ += (dz / len) * (carRadius * 0.9);
        hit = true;
      }
    }

    // Bridge parapet guardrail soft containment so cars stay safely on elevated flyover
    const surf = sampleSurfaceAt(outX, outZ, currentY);
    if (surf.isBridge && surf.height > 1.0) {
      const edgeLimit = surf.halfW - 1.35;
      if (surf.dist > edgeLimit) {
        const dx = outX - surf.cx;
        const dz = outZ - surf.cz;
        const len = Math.hypot(dx, dz) || 1;
        outX = surf.cx + (dx / len) * edgeLimit;
        outZ = surf.cz + (dz / len) * edgeLimit;
        hit = true;
      }
    }

    return { x: outX, z: outZ, hit };
  }

  function getNearestRoadPose(x, z) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < roadSegments.length; i++) {
      const s = roadSegments[i];
      const d = pointToSegDist2D(x, z, s.ax, s.az, s.bx, s.bz);
      if (d.dist < bestDist) {
        bestDist = d.dist;
        best = { s, d };
      }
    }
    if (!best) return { ...spawnPoint };
    const { s, d } = best;
    return {
      x: d.cx,
      y: s.ay + (s.by - s.ay) * d.t + 0.08,
      z: d.cz,
      yaw: Math.atan2(-(s.bx - s.ax), -(s.bz - s.az)),
    };
  }

  function getLocationLabel(x, z) {
    if (dist2D(x, z, 1345, 0) < 280) return 'NH-24 • Jungaiya Chauraha Flyover';
    if (dist2D(x, z, 0, 0) < 420) return 'Anand Nagar Town';
    if (dist2D(x, z, -479, 352) < 220) return 'Anand Nagar Railway Station';
    if (dist2D(x, z, -4100, 2100) < 550) return 'NH-730 • Toll Plaza';
    if (z < -1800) return 'NH-24 • Pharenda / Sonauli Hwy';
    if (z > 2200) return 'NH-24 • Gorakhpur Highway';
    return 'NH-24 • Anand Nagar Corridor';
  }

  function setWetness(isWet) {
    for (const mat of roadMaterials) {
      const set = mat.userData.texSet;
      mat.roughnessMap = isWet ? set.roughWet : set.roughDry;
      mat.roughness = isWet ? 0.14 : 0.88;
      mat.metalness = isWet ? 0.52 : 0.08;
      mat.envMapIntensity = isWet ? 2.8 : 0.55;
      mat.color.setHex(isWet ? 0xcbd5e1 : 0xffffff);
      mat.needsUpdate = true;
    }
    waterMat.roughness = isWet ? 0.06 : 0.14;
  }

  function setNightMode(isNight) {
    for (const bm of buildingMaterials) {
      bm.emissiveIntensity = isNight ? 1.9 : 0.0;
    }
    for (const sm of signMaterials) {
      sm.emissiveIntensity = isNight ? 0.65 : 0.08;
    }
    lampBulbMat.emissiveIntensity = isNight ? 3.2 : 0.15;
    waterMat.color.setHex(isNight ? 0x0b1f2c : 0x1b4e63);
  }

  function setQuality(level) {
    if (trunkInst && canopyLowInst && canopyTopInst) {
      const total = treeCandidates.length;
      const ratio = level === 'low' ? 0.3 : level === 'medium' ? 0.65 : 1.0;
      const count = Math.max(1, Math.floor(total * ratio));
      trunkInst.count = count;
      canopyLowInst.count = count;
      canopyTopInst.count = count;
      const castShadows = level !== 'low';
      trunkInst.castShadow = castShadows;
      canopyLowInst.castShadow = castShadows;
      canopyTopInst.castShadow = castShadows;
    }
    if (cropInstMesh) {
      const ratio = level === 'low' ? 0.35 : level === 'medium' ? 0.7 : 1.0;
      cropInstMesh.count = Math.max(1, Math.floor(cropPositions.length * ratio));
    }
  }

  function update(dt) {
    waterNormalTex.offset.x = (waterNormalTex.offset.x + dt * 0.018) % 1;
    waterNormalTex.offset.y = (waterNormalTex.offset.y + dt * 0.011) % 1;
  }

  return {
    group: mapGroup,
    stats: {
      roads: highwayFeatures.length,
      bridges: bridgeFeatures.length,
      buildings: buildingFeatures.length,
      water: waterPolys.length,
      woods: treeCandidates.length,
      farmlands: farmlandPolys.length,
    },
    spawnPoint,
    sampleSurfaceAt,
    resolveCollisions,
    getNearestRoadPose,
    getLocationLabel,
    setWetness,
    setNightMode,
    setQuality,
    update,
    miniMapData: {
      roads: miniMapRoads,
      water: waterPolys.map((w) => w.ring),
      buildings: buildingFeatures.map((b) => b.ring),
      woods: woodPolys.map((w) => w.ring),
      towns: townNodes,
    },
  };
}
