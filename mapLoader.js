import * as THREE from 'three';

// Origin centered precisely on the Anand Nagar town node in anandnagar_map.geojson
export const ORIGIN_LON = 83.27474;
export const ORIGIN_LAT = 27.10265;
const M_PER_LAT = 111320.0;
const M_PER_LON = 111320.0 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

export const BRIDGE_HEIGHT = 5.5;
const RAMP_LENGTH = 175.0;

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
  for (let i = 0; i < ring.length; i++) {
    sx += ring[i].x;
    sz += ring[i].z;
  }
  return { x: sx / ring.length, z: sz / ring.length };
}

function smoothCos(t) {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 * (1 - Math.cos(Math.PI * c));
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ==================== PROCEDURAL NATURAL PBR TEXTURES ====================

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureTex(canvas, srgb = true, rx = 1, ry = 1, maxAniso = 16, repeat = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeat) tex.repeat.set(rx, ry);
  tex.anisotropy = maxAniso;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWornAsphaltTextures({ lanes = 2, oneway = false }, maxAniso = 16) {
  const w = 512, h = 512;
  const col = makeCanvas(w, h);
  const ctx = col.getContext('2d');
  const rng = seededRand(lanes * 101 + (oneway ? 17 : 37));

  // Worn natural asphalt base (#484a4d)
  ctx.fillStyle = '#484a4d';
  ctx.fillRect(0, 0, w, h);

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const px = ((i / 4) % w) / w;
    // Subtle darker worn tire tracks in left & right wheel lanes
    const wear =
      Math.exp(-Math.pow((px - 0.27) / 0.085, 2)) +
      Math.exp(-Math.pow((px - 0.73) / 0.085, 2));
    const grain = (rng() - 0.5) * 24;
    const base = 71 - wear * 15 + grain;
    d[i] = Math.max(32, Math.min(115, base));
    d[i + 1] = Math.max(33, Math.min(117, base + 1));
    d[i + 2] = Math.max(35, Math.min(120, base + 3));
  }
  ctx.putImageData(img, 0, 0);

  // Subtle dusty edge weathering
  const dustL = ctx.createLinearGradient(0, 0, 56, 0);
  dustL.addColorStop(0, 'rgba(125, 106, 88, 0.72)');
  dustL.addColorStop(1, 'rgba(125, 106, 88, 0)');
  ctx.fillStyle = dustL;
  ctx.fillRect(0, 0, 56, h);

  const dustR = ctx.createLinearGradient(w, 0, w - 56, 0);
  dustR.addColorStop(0, 'rgba(125, 106, 88, 0.72)');
  dustR.addColorStop(1, 'rgba(125, 106, 88, 0)');
  ctx.fillStyle = dustR;
  ctx.fillRect(w - 56, 0, 56, h);

  // Subtle tar crack / patch marks for non-AI-generated realism
  ctx.strokeStyle = 'rgba(28, 30, 34, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    let cx = 60 + rng() * (w - 120);
    let cy = rng() * h;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rng() - 0.5) * 26;
      cy += 18 + rng() * 30;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Slightly weathered off-white edge lines
  ctx.fillStyle = 'rgba(223, 216, 198, 0.86)';
  ctx.fillRect(28, 0, 10, h);
  ctx.fillRect(w - 38, 0, 10, h);

  // Center lane marking
  if (oneway) {
    ctx.fillStyle = 'rgba(228, 222, 206, 0.88)';
    for (let y = 0; y < h; y += 128) {
      ctx.fillRect(w / 2 - 5, y + 18, 10, 64);
    }
  } else if (lanes >= 2) {
    ctx.fillStyle = 'rgba(218, 182, 86, 0.86)';
    for (let y = 0; y < h; y += 128) {
      ctx.fillRect(w / 2 - 5, y + 16, 10, 72);
    }
  }

  // Dry roughness map
  const roughDry = makeCanvas(w, h);
  const rd = roughDry.getContext('2d');
  rd.fillStyle = '#cfcfcf';
  rd.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    const v = 180 + Math.floor(rng() * 62);
    rd.fillStyle = `rgb(${v},${v},${v})`;
    rd.fillRect(rng() * w, rng() * h, 4 + rng() * 16, 8 + rng() * 24);
  }

  // Wet puddle roughness map
  const roughWet = makeCanvas(w, h);
  const rw = roughWet.getContext('2d');
  rw.fillStyle = '#484848';
  rw.fillRect(0, 0, w, h);
  for (let i = 0; i < 36; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const rad = 24 + rng() * 72;
    const g = rw.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, 'rgba(15,15,15,0.92)');
    g.addColorStop(1, 'rgba(110,110,110,0)');
    rw.fillStyle = g;
    rw.beginPath();
    rw.arc(px, py, rad, 0, Math.PI * 2);
    rw.fill();
  }

  return {
    map: configureTex(col, true, 1, 1, maxAniso),
    roughDry: configureTex(roughDry, false, 1, 1, maxAniso),
    roughWet: configureTex(roughWet, false, 1, 1, maxAniso),
  };
}

function createTerrainTexture(maxAniso = 16) {
  const s = 512;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(404);

  // Muted natural rural Uttar Pradesh ground (#4b5a2e)
  ctx.fillStyle = '#4b5a2e';
  ctx.fillRect(0, 0, s, s);

  // Subtle patchwork khet tone blocks baked into base ground
  for (let gx = 0; gx < 4; gx++) {
    for (let gz = 0; gz < 4; gz++) {
      const shade = rng();
      ctx.fillStyle =
        shade < 0.33
          ? 'rgba(84, 96, 48, 0.32)'
          : shade < 0.66
            ? 'rgba(118, 102, 58, 0.24)'
            : 'rgba(64, 78, 38, 0.3)';
      ctx.fillRect(gx * 128, gz * 128, 126, 126);
      ctx.strokeStyle = 'rgba(104, 86, 62, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(gx * 128, gz * 128, 128, 128);
    }
  }

  for (let i = 0; i < 2400; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 4 + rng() * 18;
    const tone = rng();
    ctx.fillStyle =
      tone < 0.4
        ? 'rgba(72, 86, 42, 0.22)'
        : tone < 0.75
          ? 'rgba(116, 98, 64, 0.16)'
          : 'rgba(60, 72, 34, 0.2)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTex(c, true, 120, 120, maxAniso);
}

function createShoulderTexture(maxAniso = 16) {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(888);
  // Dusty earthen shoulder (#7d6a58)
  ctx.fillStyle = '#7d6a58';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 1200; i++) {
    const v = rng();
    ctx.fillStyle = v < 0.45 ? 'rgba(98,82,66,0.4)' : v < 0.8 ? 'rgba(142,124,102,0.3)' : 'rgba(76,84,52,0.2)';
    ctx.fillRect(rng() * s, rng() * s, 3 + rng() * 10, 3 + rng() * 12);
  }
  return configureTex(c, true, 1, 1, maxAniso);
}

function createResidentialGroundTexture(maxAniso = 16) {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(777);
  ctx.fillStyle = '#7a6c5a';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(98,88,74,0.35)' : 'rgba(138,125,108,0.22)';
    ctx.fillRect(rng() * s, rng() * s, 6 + rng() * 18, 6 + rng() * 18);
  }
  return configureTex(c, true, 0.03, 0.03, maxAniso);
}

function createBuildingFacadeTextures(seed, baseColor, trimColor, brickMix = false, maxAniso = 16) {
  const w = 256, h = 256;
  const col = makeCanvas(w, h);
  const ctx = col.getContext('2d');
  const emi = makeCanvas(w, h);
  const ect = emi.getContext('2d');
  const rng = seededRand(seed);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  if (brickMix) {
    // Subtle weathered Indian red brick courses
    for (let y = 0; y < h; y += 12) {
      const off = (y / 12) % 2 === 0 ? 0 : 12;
      for (let x = -12; x < w; x += 24) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(128, 62, 42, 0.35)' : 'rgba(164, 92, 66, 0.25)';
        ctx.fillRect(x + off, y, 22, 10);
      }
    }
  }

  // Sun-faded plaster streaks & damp grime near base
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.055)' : 'rgba(255,248,235,0.04)';
    ctx.fillRect(rng() * w, rng() * h, 6 + rng() * 20, 8 + rng() * 28);
  }
  const grime = ctx.createLinearGradient(0, h - 55, 0, h);
  grime.addColorStop(0, 'rgba(42,36,28,0)');
  grime.addColorStop(1, 'rgba(42,36,28,0.34)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, h - 55, w, 55);

  ect.fillStyle = '#000000';
  ect.fillRect(0, 0, w, h);

  const floors = 4, cols = 4;
  const fh = h / floors, cw = w / cols;
  for (let r = 0; r < floors; r++) {
    ctx.fillStyle = trimColor;
    ctx.fillRect(0, r * fh, w, 6);
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 14;
      const wy = r * fh + 16;
      const ww = cw - 28;
      const wh = fh - 28;

      ctx.fillStyle = '#252b33';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, '#3a4b5c');
      g.addColorStop(1, '#19222d');
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(200,206,214,0.42)';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + wh * 0.55, ww, 2);

      if (rng() > 0.32) {
        ect.fillStyle = rng() > 0.25 ? (rng() > 0.5 ? '#ffca6b' : '#ffa64c') : '#d7e9ff';
        ect.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  return {
    map: configureTex(col, true, 0.08, 0.08, maxAniso),
    emissiveMap: configureTex(emi, true, 0.08, 0.08, maxAniso),
  };
}

function createHouseTexture(baseColor, shutterColor, seed, maxAniso = 16) {
  const w = 128, h = 128;
  const col = makeCanvas(w, h);
  const ctx = col.getContext('2d');
  const emi = makeCanvas(w, h);
  const ect = emi.getContext('2d');
  const rng = seededRand(seed);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,250,240,0.05)';
    ctx.fillRect(rng() * w, rng() * h, 6 + rng() * 14, 6 + rng() * 14);
  }
  const grime = ctx.createLinearGradient(0, h - 26, 0, h);
  grime.addColorStop(0, 'rgba(40,34,26,0)');
  grime.addColorStop(1, 'rgba(40,34,26,0.32)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, h - 26, w, 26);

  ect.fillStyle = '#000000';
  ect.fillRect(0, 0, w, h);

  // Upper floor windows
  for (const wx of [20, 76]) {
    ctx.fillStyle = '#262c34';
    ctx.fillRect(wx, 22, 30, 28);
    ctx.fillStyle = '#405163';
    ctx.fillRect(wx + 3, 25, 24, 22);
    if (rng() > 0.35) {
      ect.fillStyle = '#ffbe66';
      ect.fillRect(wx + 3, 25, 24, 22);
    }
  }

  // Shop shutter or ground door
  ctx.fillStyle = shutterColor;
  ctx.fillRect(26, 74, 76, 52);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  for (let y = 78; y < 126; y += 6) {
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(102, y);
    ctx.stroke();
  }

  return {
    map: configureTex(col, true, 1, 1, maxAniso, false),
    emissiveMap: configureTex(emi, true, 1, 1, maxAniso, false),
  };
}

function createFoliageCutoutTexture(seed = 1, maxAniso = 16) {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(seed);
  ctx.clearRect(0, 0, s, s);

  // Layered organic Indian neem/mango leaf spray clusters (alpha-cutout!)
  const greens = ['#324722', '#3f5628', '#4b632d', '#587035', '#2a3d1d'];
  for (let i = 0; i < 165; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.65) * 96;
    const x = s / 2 + Math.cos(a) * rad;
    const y = s / 2 + Math.sin(a) * rad * 0.88;
    const rw = 10 + rng() * 18;
    const rh = 6 + rng() * 10;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng() * Math.PI);
    ctx.fillStyle = greens[Math.floor(rng() * greens.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return configureTex(c, true, 1, 1, maxAniso, false);
}

function createWaterNormalTexture(maxAniso = 8) {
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
        Math.cos(u * 4 + v * 2) * 0.24 +
        Math.cos(u * 7 - v * 5) * 0.14 +
        Math.sin(u * 11 + v * 3) * 0.08;
      const ny =
        Math.sin(u * 3 - v * 5) * 0.24 +
        Math.sin(u * 6 + v * 8) * 0.13 +
        Math.cos(u * 9 - v * 4) * 0.08;
      const idx = (y * s + x) * 4;
      d[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = 240;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTex(c, false, 0.06, 0.06, maxAniso);
}

function createBarkTexture(maxAniso = 8) {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const rng = seededRand(505);
  ctx.fillStyle = '#4a3a2b';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(38,26,18,0.58)' : 'rgba(98,80,62,0.34)';
    ctx.fillRect(rng() * s, rng() * s, 2 + rng() * 5, 16 + rng() * 42);
  }
  return configureTex(c, true, 1, 2, maxAniso);
}

// High-resolution crisp 2048x512 bilingual NHAI green signboard texture
function createSignTexture(titleTop, lines, badgeText = 'NH-24', maxAniso = 16) {
  const w = 2048, h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#086036';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 18;
  drawRoundedRect(ctx, 22, 22, w - 44, h - 44, 24);
  ctx.stroke();

  if (badgeText) {
    ctx.fillStyle = '#f0c419';
    drawRoundedRect(ctx, 68, 56, 265, 106, 18);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = '800 62px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 200, 110);
  }

  ctx.fillStyle = '#fde68a';
  ctx.font = '800 66px system-ui, "Noto Sans Devanagari", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleTop, badgeText ? 380 : 80, 110);

  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.fillRect(68, 190, w - 136, 5);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 72px system-ui, "Noto Sans Devanagari", sans-serif';
  const rowStep = lines.length === 1 ? 0 : 122;
  const startY = lines.length === 1 ? 335 : 276;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 86, startY + idx * rowStep);
  });

  return configureTex(c, true, 1, 1, maxAniso, false);
}

// ==================== GEOMETRY HELPERS ====================

function subdividePolyline(pts, maxStep = 14) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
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

function buildRoadRibbonGeometry(points, width, shoulderExtra = 2.6) {
  const n = points.length;
  const halfW = width * 0.5;
  const fullW = halfW + shoulderExtra;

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
    rights.push({ x: -tz, z: tx });
  }

  const positions = [], uvs = [], indices = [];
  const sPos = [], sUv = [], sIdx = [];

  for (let i = 0; i < n; i++) {
    const p = points[i];
    const r = rights[i];
    const v = arcLen[i] / 18.0;

    positions.push(p.x - r.x * halfW, p.y, p.z - r.z * halfW);
    positions.push(p.x + r.x * halfW, p.y, p.z + r.z * halfW);
    uvs.push(0, v, 1, v);

    const sy = p.y - 0.02;
    sPos.push(p.x - r.x * fullW, sy, p.z - r.z * fullW);
    sPos.push(p.x + r.x * fullW, sy, p.z + r.z * fullW);
    sUv.push(0, arcLen[i] / 10.0, 1, arcLen[i] / 10.0);

    if (i < n - 1) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      // CCW winding when viewed from +Y so face normals point UP
      indices.push(a, b, c, b, d, c);
      sIdx.push(a, b, c, b, d, c);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();

  const shoulderGeo = new THREE.BufferGeometry();
  shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  shoulderGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  shoulderGeo.setIndex(sIdx);
  shoulderGeo.computeVertexNormals();

  return { roadGeo, shoulderGeo, rights, arcLen };
}

function buildBridgeStructureGeometry(points, rights, width) {
  const halfW = width * 0.5 + 1.0;
  const parapetH = 1.0;
  const parapetT = 0.42;
  const girderD = 0.95;

  const parapetPos = [], parapetIdx = [];
  const girderPos = [], girderIdx = [];

  const pushBoxStrip = (arrPos, arrIdx, i, sideSign, xIn, xOut, yBot, yTop) => {
    const p0 = points[i], r0 = rights[i];
    const p1 = points[i + 1], r1 = rights[i + 1];
    const bIdx = arrPos.length / 3;

    const ax = p0.x + r0.x * sideSign * xIn, az = p0.z + r0.z * sideSign * xIn;
    const bx = p0.x + r0.x * sideSign * xOut, bz = p0.z + r0.z * sideSign * xOut;
    const cx = p1.x + r1.x * sideSign * xIn, cz = p1.z + r1.z * sideSign * xIn;
    const dx = p1.x + r1.x * sideSign * xOut, dz = p1.z + r1.z * sideSign * xOut;

    arrPos.push(
      ax, p0.y + yBot, az, bx, p0.y + yBot, bz, ax, p0.y + yTop, az, bx, p0.y + yTop, bz,
      cx, p1.y + yBot, cz, dx, p1.y + yBot, dz, cx, p1.y + yTop, cz, dx, p1.y + yTop, dz
    );
    arrIdx.push(bIdx + 2, bIdx + 6, bIdx + 3, bIdx + 3, bIdx + 6, bIdx + 7);
    arrIdx.push(bIdx + 0, bIdx + 2, bIdx + 4, bIdx + 4, bIdx + 2, bIdx + 6);
    arrIdx.push(bIdx + 1, bIdx + 5, bIdx + 3, bIdx + 3, bIdx + 5, bIdx + 7);
    arrIdx.push(bIdx + 0, bIdx + 4, bIdx + 1, bIdx + 1, bIdx + 4, bIdx + 5);
  };

  for (let i = 0; i < points.length - 1; i++) {
    const avgY = 0.5 * (points[i].y + points[i + 1].y);
    if (avgY > 0.35) {
      pushBoxStrip(parapetPos, parapetIdx, i, -1, halfW - parapetT, halfW, -0.1, parapetH);
      pushBoxStrip(parapetPos, parapetIdx, i, 1, halfW - parapetT, halfW, -0.1, parapetH);
    }
    if (avgY > 1.1) {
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
    if (i === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  }
  shape.closePath();
  return shape;
}

// ==================== MAIN MAP LOADER ====================

export async function loadAnandNagarMap(scene, geojsonUrl = './anandnagar_map.geojson', options = {}) {
  const maxAniso = options.maxAnisotropy || 16;
  const res = await fetch(geojsonUrl);
  if (!res.ok) throw new Error(`Failed to load ${geojsonUrl}: HTTP ${res.status}`);
  const geojson = await res.json();

  const mapGroup = new THREE.Group();
  mapGroup.name = 'AnandNagarRealMap';
  scene.add(mapGroup);

  // Materials
  const roadMaterials = [];
  const asphaltTexSets = {
    trunkOne: createWornAsphaltTextures({ lanes: 2, oneway: true }, maxAniso),
    trunkTwo: createWornAsphaltTextures({ lanes: 2, oneway: false }, maxAniso),
    primary: createWornAsphaltTextures({ lanes: 2, oneway: false }, maxAniso),
    secondary: createWornAsphaltTextures({ lanes: 1, oneway: false }, maxAniso),
  };

  const makeRoadMat = (texSet) => {
    const mat = new THREE.MeshStandardMaterial({
      map: texSet.map,
      roughnessMap: texSet.roughDry,
      roughness: 0.9,
      metalness: 0.06,
      envMapIntensity: 0.5,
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
    map: createShoulderTexture(maxAniso),
    roughness: 0.98,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xa7a196,
    roughness: 0.9,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x5f6b78,
    roughness: 0.45,
    metalness: 0.68,
  });

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: new THREE.Color(0xffb347),
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });

  // Base terrain at strictly y = 0.0
  const terrainGeo = new THREE.PlaneGeometry(36000, 36000, 1, 1);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: createTerrainTexture(maxAniso),
    roughness: 0.98,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.position.y = 0;
  mapGroup.add(terrainMesh);

  // Feature buckets
  const highwayFeatures = [];
  const bridgeFeatures = [];
  const buildingFeatures = [];
  const residentialPolys = [];
  const farmlandPolys = [];
  const woodPolys = [];
  const waterPolys = [];
  const levelCrossings = [];
  const tollBooths = [];
  const placeNodes = [];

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
      else if (p.place) placeNodes.push({ ...pt, name: p.name || '', place: p.place });
    }
  }

  // Bridge endpoints
  const bridgeEnds = [];
  for (const b of bridgeFeatures) {
    bridgeEnds.push(b.rawPts[0], b.rawPts[b.rawPts.length - 1]);
  }
  const nearBridgeEnd = (pt) => bridgeEnds.some((be) => dist2D(pt.x, pt.z, be.x, be.z) < 6.0);

  // Build highways & collect traffic paths
  const roadSegments = [];
  const miniMapRoads = [];
  const underpassTrunkPts = [];
  const trafficPaths = [];
  const elevatedRoadPts = [];

  for (const hw of highwayFeatures) {
    const p = hw.props;
    const isBridge = p.bridge === 'yes';
    const isOneWay = p.oneway === 'yes';
    const isTrunk = p.highway === 'trunk';
    const isPrimary = p.highway === 'primary';
    const width = isTrunk ? (isOneWay ? 9.6 : 11.4) : isPrimary ? 9.0 : 6.8;
    // Exact layered heights: secondary 0.085, primary 0.095, trunk 0.11, bridge 5.5m
    const baseLift = isTrunk ? 0.11 : isPrimary ? 0.095 : 0.085;

    let pts = hw.rawPts.map((pt) => ({ ...pt, y: isBridge ? BRIDGE_HEIGHT : baseLift }));

    let hasRamp = false;
    if (!isBridge && isTrunk) {
      const startAtBridge = nearBridgeEnd(pts[0]);
      const endAtBridge = nearBridgeEnd(pts[pts.length - 1]);
      if (startAtBridge || endAtBridge) {
        hasRamp = true;
        pts = subdividePolyline(pts, 10);
        const fromStart = [0];
        for (let i = 1; i < pts.length; i++) {
          fromStart.push(fromStart[i - 1] + dist2D(pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z));
        }
        const total = fromStart[fromStart.length - 1];
        for (let i = 0; i < pts.length; i++) {
          let h = baseLift;
          if (startAtBridge && fromStart[i] < RAMP_LENGTH) {
            h = Math.max(h, baseLift + (BRIDGE_HEIGHT - baseLift) * smoothCos(1 - fromStart[i] / RAMP_LENGTH));
          }
          if (endAtBridge && total - fromStart[i] < RAMP_LENGTH) {
            h = Math.max(h, baseLift + (BRIDGE_HEIGHT - baseLift) * smoothCos(1 - (total - fromStart[i]) / RAMP_LENGTH));
          }
          pts[i].y = h;
        }
      } else {
        pts = subdividePolyline(pts, 35);
        if (p.ref === 'NH730') underpassTrunkPts.push(pts);
      }
    } else if (isBridge) {
      pts = subdividePolyline(pts, 10);
      pts.forEach((pt) => { pt.y = BRIDGE_HEIGHT; });
    }

    const matKey = isTrunk ? (isOneWay ? 'trunkOne' : 'trunkTwo') : isPrimary ? 'primary' : 'secondary';
    const { roadGeo, shoulderGeo, rights } = buildRoadRibbonGeometry(pts, width, isBridge ? 1.0 : 2.8);

    const roadMesh = new THREE.Mesh(roadGeo, roadMatMap[matKey]);
    roadMesh.receiveShadow = true;
    roadMesh.castShadow = isBridge || hasRamp;
    mapGroup.add(roadMesh);

    const shoulderMesh = new THREE.Mesh(shoulderGeo, isBridge || hasRamp ? concreteMat : shoulderMat);
    shoulderMesh.receiveShadow = true;
    shoulderMesh.castShadow = isBridge;
    mapGroup.add(shoulderMesh);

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

      if (isBridge) {
        const pierGeo = new THREE.CylinderGeometry(0.82, 1.0, BRIDGE_HEIGHT - 0.7, 12);
        const capGeo = new THREE.BoxGeometry(width + 1.4, 0.85, 2.2);
        const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.2, 6);
        const armGeo = new THREE.BoxGeometry(1.5, 0.1, 0.14);
        const bulbGeo = new THREE.BoxGeometry(0.5, 0.12, 0.24);

        const pierIndices = [0, Math.floor(pts.length * 0.25), Math.floor(pts.length * 0.72), pts.length - 1];
        for (const pi of pierIndices) {
          const pt = pts[pi], rt = rights[pi];
          let tooClose = false;
          for (const uLine of underpassTrunkPts) {
            for (let k = 0; k < uLine.length - 1; k++) {
              if (pointToSegDist2D(pt.x, pt.z, uLine[k].x, uLine[k].z, uLine[k + 1].x, uLine[k + 1].z).dist < 11.5) {
                tooClose = true;
              }
            }
          }
          if (tooClose) continue;
          const cap = new THREE.Mesh(capGeo, concreteMat);
          cap.position.set(pt.x, BRIDGE_HEIGHT - 1.1, pt.z);
          cap.rotation.y = Math.atan2(rt.x, rt.z) + Math.PI / 2;
          cap.castShadow = true;
          mapGroup.add(cap);

          for (const off of [-width * 0.34, width * 0.34]) {
            const pier = new THREE.Mesh(pierGeo, concreteMat);
            pier.position.set(pt.x + rt.x * off, (BRIDGE_HEIGHT - 0.7) / 2, pt.z + rt.z * off);
            pier.castShadow = true;
            pier.receiveShadow = true;
            mapGroup.add(pier);
          }
        }

        for (let i = 1; i < pts.length; i += 4) {
          const pt = pts[i], rt = rights[i];
          const side = isOneWay ? (p['@id'] === 'way/973536974' ? -1 : 1) : 1;
          const baseX = pt.x + rt.x * side * (width * 0.5 + 0.85);
          const baseZ = pt.z + rt.z * side * (width * 0.5 + 0.85);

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
      elevatedRoadPts.push({ pts, rights, width });
    }

    for (let i = 0; i < pts.length - 1; i++) {
      roadSegments.push({
        ax: pts[i].x, ay: pts[i].y, az: pts[i].z,
        bx: pts[i + 1].x, by: pts[i + 1].y, bz: pts[i + 1].z,
        halfW: width * 0.5 + 1.4,
        surface: isBridge ? 'bridge' : 'asphalt',
        isBridge, hasRamp,
        highway: p.highway,
        ref: p.ref || '',
        id: hw.id,
      });
    }

    miniMapRoads.push({
      pts: hw.rawPts.map((pt) => ({ x: pt.x, z: pt.z })),
      highway: p.highway,
      isBridge,
      ref: p.ref || '',
    });

    // Save main road polylines for traffic spawning
    if (hw.rawPts.length >= 3) {
      trafficPaths.push({
        id: hw.id,
        ref: p.ref || '',
        highway: p.highway,
        oneway: isOneWay,
        width,
        pts,
        rights,
      });
    }
  }

  // Spatial grid index for road segments
  const CELL = 100;
  const roadGrid = new Map();
  const keyFor = (cx, cz) => `${cx},${cz}`;
  for (let idx = 0; idx < roadSegments.length; idx++) {
    const s = roadSegments[idx];
    const pad = s.halfW + 6;
    const minCx = Math.floor((Math.min(s.ax, s.bx) - pad) / CELL);
    const maxCx = Math.floor((Math.max(s.ax, s.bx) + pad) / CELL);
    const minCz = Math.floor((Math.min(s.az, s.bz) - pad) / CELL);
    const maxCz = Math.floor((Math.max(s.az, s.bz) + pad) / CELL);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const k = keyFor(cx, cz);
        let bucket = roadGrid.get(k);
        if (!bucket) { bucket = []; roadGrid.set(k, bucket); }
        bucket.push(idx);
      }
    }
  }

  const minDistToAnyRoad = (x, z) => {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    let minD = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = roadGrid.get(keyFor(cx + dx, cz + dz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const s = roadSegments[bucket[i]];
          const d = pointToSegDist2D(x, z, s.ax, s.az, s.bx, s.bz).dist - s.halfW;
          if (d < minD) minD = d;
        }
      }
    }
    return minD;
  };

  // ==================== CRISP 2048x512 BILINGUAL NHAI SIGNBOARDS ====================
  const signMaterials = [];
  const addOverheadGantry = (x, z, headingRad, span, titleTop, lines, badge = 'NH-24') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = headingRad;

    const pillarH = 7.4;
    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.28, pillarH, 10);
    const lp = new THREE.Mesh(pillarGeo, steelMat);
    lp.position.set(-span / 2, pillarH / 2, 0);
    lp.castShadow = true;
    const rp = lp.clone();
    rp.position.x = span / 2;

    const trussGeo = new THREE.BoxGeometry(span + 0.8, 0.48, 0.48);
    const tTop = new THREE.Mesh(trussGeo, steelMat);
    tTop.position.set(0, pillarH - 0.15, 0);
    tTop.castShadow = true;
    const tBot = new THREE.Mesh(trussGeo, steelMat);
    tBot.position.set(0, pillarH - 1.75, 0);

    const signTex = createSignTexture(titleTop, lines, badge, maxAniso);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: signTex,
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.12,
    });
    signMaterials.push(signMat);

    const boardW = Math.min(span - 1.0, 11.4);
    const board = new THREE.Mesh(new THREE.BoxGeometry(boardW, 2.85, 0.18), [
      steelMat, steelMat, steelMat, steelMat, signMat, signMat,
    ]);
    board.position.set(0, pillarH - 0.85, 0.34);
    board.castShadow = true;
    g.add(lp, rp, tTop, tBot, board);
    mapGroup.add(g);
  };

  const addRoadsideSign = (x, z, headingRad, titleTop, lines, badge = 'NH-24') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = headingRad;

    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 4.8, 8);
    const p1 = new THREE.Mesh(postGeo, steelMat);
    p1.position.set(-1.55, 2.4, 0);
    p1.castShadow = true;
    const p2 = p1.clone();
    p2.position.x = 1.55;

    const signTex = createSignTexture(titleTop, lines, badge, maxAniso);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: signTex,
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.12,
    });
    signMaterials.push(signMat);

    const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.55, 0.12), [
      steelMat, steelMat, steelMat, steelMat, signMat, signMat,
    ]);
    board.position.set(0, 4.05, 0.1);
    board.castShadow = true;
    g.add(p1, p2, board);
    mapGroup.add(g);
  };

  // Spawn point on NH-24 northbound approaching Jungaiya Chauraha gantry & flyover
  const nh24North = highwayFeatures.find((h) => h.id === 'way/61215427');
  let spawnPoint = { x: 1275, y: 0.11, z: 300, yaw: 0 };
  if (nh24North && nh24North.rawPts.length >= 6) {
    const pA = nh24North.rawPts[nh24North.rawPts.length - 6];
    const pB = nh24North.rawPts[nh24North.rawPts.length - 5];
    const pC = nh24North.rawPts[nh24North.rawPts.length - 4];
    const yaw = Math.atan2(-(pB.x - pA.x), -(pB.z - pA.z));
    // Place car firmly centered along the segment (avoids sitting near endpoint cut)
    spawnPoint = {
      x: pA.x + (pB.x - pA.x) * 0.45,
      y: 0.12,
      z: pA.z + (pB.z - pA.z) * 0.45,
      yaw,
    };

    const gx = pB.x + (pC.x - pB.x) * 0.18;
    const gz = pB.z + (pC.z - pB.z) * 0.18;
    const gYaw = Math.atan2(-(pC.x - pB.x), -(pC.z - pB.z));
    addOverheadGantry(gx, gz, gYaw, 13.0, 'JUNGAIYA CHAURAHA', [
      '↑  SONAULI / GORAKHPUR   NH-24',
      '←  ANAND NAGAR • आनंदनगर',
    ], 'NH-24');

    const rx = pA.x + (pB.x - pA.x) * 0.8 + Math.cos(yaw) * 7.6;
    const rz = pA.z + (pB.z - pA.z) * 0.8 - Math.sin(yaw) * 7.6;
    addRoadsideSign(rx, rz, yaw, 'PHARENDA • फरेंदा', [
      '↑  ANAND NAGAR • आनंदनगर  2 KM',
      '↑  SONAULI / GORAKHPUR   42 KM',
    ], 'NH-24');
  }

  const nh730West = highwayFeatures.find((h) => h.id === 'way/92299554');
  if (nh730West && nh730West.rawPts.length >= 4) {
    const a = nh730West.rawPts[1], b = nh730West.rawPts[2];
    const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    addOverheadGantry(a.x, a.z, yaw, 13.8, 'ANAND NAGAR • आनंदनगर', [
      '→  JUNGAIYA CHAURAHA  1.4 KM',
      '↑  SONAULI / GORAKHPUR',
    ], 'NH-730');
  }

  const nh24South = highwayFeatures.find((h) => h.id === 'way/973536975');
  if (nh24South && nh24South.rawPts.length >= 5) {
    const a = nh24South.rawPts[4], b = nh24South.rawPts[3];
    const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    addRoadsideSign(a.x - 8.0, a.z, yaw, 'ANAND NAGAR • आनंदनगर', [
      '↑  JUNGAIYA CHAURAHA',
      '→  PHARENDA • फरेंदा',
    ], 'NH-24');
  }

  // ==================== PONDS / BASINS (ALL natural=water AT y = 0.06m) ====================
  const waterNormalTex = createWaterNormalTexture(maxAniso);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a545d,
    roughness: 0.16,
    metalness: 0.14,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    normalMap: waterNormalTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });

  const bankMat = new THREE.MeshStandardMaterial({
    color: 0x6f5d49,
    roughness: 0.98,
    side: THREE.DoubleSide,
  });

  for (const wPoly of waterPolys) {
    // Earthen bank rim slightly beneath/wider
    const shape = buildPolygonShape(wPoly.ring);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMat);
    mesh.position.y = 0.06;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);

    // Subtle dusty earthen bund ring around pond edges
    const bankLine = [];
    for (let i = 0; i < wPoly.ring.length; i++) {
      bankLine.push(wPoly.ring[i]);
    }
    const bGeo = buildRoadRibbonGeometry(bankLine.map((p) => ({ x: p.x, y: 0.09, z: p.z })), 2.2, 0.2).roadGeo;
    const bankMesh = new THREE.Mesh(bGeo, bankMat);
    bankMesh.receiveShadow = true;
    mapGroup.add(bankMesh);
  }

  // ==================== ALL 12 EXPLICIT GEOJSON BUILDINGS ====================
  const buildingMaterials = [];
  const facadeDefs = [
    createBuildingFacadeTextures(101, '#cfc3ac', '#8f8472', false, maxAniso),
    createBuildingFacadeTextures(202, '#a8644c', '#7c4c3a', true, maxAniso),
    createBuildingFacadeTextures(303, '#c8ba9e', '#8e8474', false, maxAniso),
    createBuildingFacadeTextures(404, '#9b968c', '#6e6a64', false, maxAniso),
  ];
  for (const pair of facadeDefs) {
    buildingMaterials.push(new THREE.MeshStandardMaterial({
      map: pair.map,
      emissive: new THREE.Color(0xffb85c),
      emissiveMap: pair.emissiveMap,
      emissiveIntensity: 0.0,
      roughness: 0.9,
      metalness: 0.04,
    }));
  }

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c766e, roughness: 0.96 });
  const tankBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e5c8e, roughness: 0.55 });
  const hondaRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 });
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
    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);

    const mesh = new THREE.Mesh(geo, [roofMat, buildingMaterials[i % buildingMaterials.length]]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);

    const bounds = polygonBounds(b.ring);
    const center = polygonCenter(b.ring);

    // Rooftop water tank detail on commercial/office/houses
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.35, 10), tankBlueMat);
    tank.position.set(center.x, height + 0.68, center.z);
    mapGroup.add(tank);

    // Hero building architectural identity details
    if (p.name && p.name.includes('Honda')) {
      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(8, bounds.maxX - bounds.minX + 0.4), 1.4, Math.max(8, bounds.maxZ - bounds.minZ + 0.4)),
        hondaRedMat
      );
      fascia.position.set(center.x, height - 0.5, center.z);
      mapGroup.add(fascia);
    }
    if (p.building === 'train_station') {
      const stnTex = createSignTexture('ANAND NAGAR • आनंदनगर', ['RAILWAY STATION • रेलवे स्टेशन'], 'N.E.R', maxAniso);
      const stnBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 3.2),
        new THREE.MeshBasicMaterial({ map: stnTex, side: THREE.DoubleSide })
      );
      stnBoard.position.set(center.x, height + 1.8, center.z);
      mapGroup.add(stnBoard);
    }
    if (p.amenity === 'place_of_worship') {
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(3.2, 5.8, 8),
        new THREE.MeshStandardMaterial({ color: 0xc26c34, roughness: 0.72 })
      );
      spire.position.set(center.x, height + 2.9, center.z);
      spire.castShadow = true;
      mapGroup.add(spire);
    }

    buildingColliders.push({ ring: b.ring, bounds, center, height, name: p.name || '' });
  }

  // ==================== POPULATED RESIDENTIAL & VILLAGE HOUSES/SHOPS ====================
  const resMat = new THREE.MeshStandardMaterial({
    map: createResidentialGroundTexture(maxAniso),
    roughness: 0.98,
    side: THREE.DoubleSide,
  });
  for (const rp of residentialPolys) {
    const shape = buildPolygonShape(rp.ring);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, resMat);
    mesh.position.y = 0.03;
    mesh.receiveShadow = true;
    mapGroup.add(mesh);
  }

  // Helper to verify spot is clear of roads, ponds, and explicit buildings
  const isSpotClearForHouse = (x, z, clearance = 11.5) => {
    if (minDistToAnyRoad(x, z) < clearance) return false;
    for (const wp of waterPolys) {
      if (pointInPolygon(x, z, wp.ring)) return false;
    }
    for (const bc of buildingColliders) {
      if (x >= bc.bounds.minX - 6 && x <= bc.bounds.maxX + 6 && z >= bc.bounds.minZ - 6 && z <= bc.bounds.maxZ + 6) {
        return false;
      }
    }
    return true;
  };

  // Generate authentic clusters inside all residential polygons AND around place nodes
  const housePositions = [];
  const hRng = seededRand(8080);

  for (const rp of residentialPolys) {
    const b = polygonBounds(rp.ring);
    const step = 38;
    for (let x = b.minX; x <= b.maxX; x += step) {
      for (let z = b.minZ; z <= b.maxZ; z += step) {
        if (housePositions.length > 260) break;
        const px = x + (hRng() - 0.5) * 16;
        const pz = z + (hRng() - 0.5) * 16;
        if (pointInPolygon(px, pz, rp.ring) && isSpotClearForHouse(px, pz, 11)) {
          housePositions.push({
            x: px, z: pz,
            w: 7.2 + hRng() * 5.2,
            d: 6.8 + hRng() * 4.8,
            h: 3.9 + hRng() * 6.4, // 1 to 3 stories
            rot: Math.floor(hRng() * 4) * (Math.PI / 2) + (hRng() - 0.5) * 0.25,
            style: Math.floor(hRng() * 4),
            hasTank: hRng() > 0.35,
            hasAwning: hRng() > 0.52,
          });
        }
      }
    }
  }

  // Also add compact rural clusters around place=town/village/hamlet nodes
  for (const pn of placeNodes) {
    const count = pn.place === 'town' ? 10 : pn.place === 'village' ? 5 : 3;
    for (let k = 0; k < count; k++) {
      if (housePositions.length > 380) break;
      const ang = (k / count) * Math.PI * 2 + hRng() * 0.8;
      const rad = 18 + hRng() * (pn.place === 'town' ? 85 : 46);
      const px = pn.x + Math.cos(ang) * rad;
      const pz = pn.z + Math.sin(ang) * rad;
      if (isSpotClearForHouse(px, pz, 11)) {
        housePositions.push({
          x: px, z: pz,
          w: 6.5 + hRng() * 4.5,
          d: 6.2 + hRng() * 4.2,
          h: 3.8 + hRng() * 5.2,
          rot: Math.floor(hRng() * 4) * (Math.PI / 2) + (hRng() - 0.5) * 0.2,
          style: Math.floor(hRng() * 4),
          hasTank: hRng() > 0.4,
          hasAwning: hRng() > 0.65,
        });
      }
    }
  }

  // Batch houses/shops by style using InstancedMesh (blazing fast draw calls!)
  const houseStyles = [
    createHouseTexture('#c9ba9e', '#52606d', 11, maxAniso), // Cream plaster + grey shutter
    createHouseTexture('#a7674c', '#3c4d3e', 22, maxAniso), // Weathered brick + green shutter
    createHouseTexture('#b9a47e', '#4b5563', 33, maxAniso), // Sun-faded ochre
    createHouseTexture('#a49e93', '#334155', 44, maxAniso), // Raw muted concrete
  ];
  const houseMats = houseStyles.map((st) => {
    const m = new THREE.MeshStandardMaterial({
      map: st.map,
      emissive: new THREE.Color(0xffb85c),
      emissiveMap: st.emissiveMap,
      emissiveIntensity: 0.0,
      roughness: 0.92,
    });
    buildingMaterials.push(m);
    return m;
  });

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  unitBox.translate(0, 0.5, 0);
  const tankGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.95, 8);
  const awningGeo = new THREE.BoxGeometry(1.05, 0.14, 0.32);
  const awningMat = new THREE.MeshStandardMaterial({ color: 0x3f6478, roughness: 0.85 });
  const dummy = new THREE.Object3D();

  const tankList = [];
  const awningList = [];
  const houseInsts = [];

  for (let s = 0; s < 4; s++) {
    const items = housePositions.filter((hp) => hp.style === s);
    if (!items.length) continue;
    const inst = new THREE.InstancedMesh(unitBox, houseMats[s], items.length);
    inst.castShadow = false; // Enabled on High quality to preserve smooth mobile FPS
    inst.receiveShadow = true;
    items.forEach((hp, i) => {
      dummy.position.set(hp.x, 0, hp.z);
      dummy.rotation.set(0, hp.rot, 0);
      dummy.scale.set(hp.w, hp.h, hp.d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (hp.hasTank) tankList.push(hp);
      if (hp.hasAwning) awningList.push(hp);
    });
    inst.instanceMatrix.needsUpdate = true;
    mapGroup.add(inst);
    houseInsts.push(inst);
  }

  if (tankList.length > 0) {
    const tankInst = new THREE.InstancedMesh(tankGeo, tankBlueMat, tankList.length);
    tankList.forEach((hp, i) => {
      dummy.position.set(hp.x + 0.8, hp.h + 0.48, hp.z - 0.6);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tankInst.setMatrixAt(i, dummy.matrix);
    });
    tankInst.instanceMatrix.needsUpdate = true;
    mapGroup.add(tankInst);
  }

  if (awningList.length > 0) {
    const awnInst = new THREE.InstancedMesh(awningGeo, awningMat, awningList.length);
    awningList.forEach((hp, i) => {
      dummy.position.set(hp.x + Math.sin(hp.rot) * (hp.d * 0.54), 2.75, hp.z + Math.cos(hp.rot) * (hp.d * 0.54));
      dummy.rotation.set(0.22, hp.rot, 0);
      dummy.scale.set(hp.w * 0.85, 1, 4.2);
      dummy.updateMatrix();
      awnInst.setMatrixAt(i, dummy.matrix);
    });
    awnInst.instanceMatrix.needsUpdate = true;
    mapGroup.add(awnInst);
  }

  // ==================== AUTHENTIC UP AGRICULTURAL FIELDS (KHET) + MED + CROPS ====================
  const isInsideProtectedZone = (x, z) => {
    if (minDistToAnyRoad(x, z) < 12) return true;
    for (const wp of waterPolys) if (pointInPolygon(x, z, wp.ring)) return true;
    for (const rp of residentialPolys) if (pointInPolygon(x, z, rp.ring)) return true;
    for (const wd of woodPolys) if (pointInPolygon(x, z, wd.ring)) return true;
    for (const bc of buildingColliders) {
      if (x >= bc.bounds.minX - 10 && x <= bc.bounds.maxX + 10 && z >= bc.bounds.minZ - 10 && z <= bc.bounds.maxZ + 10) return true;
    }
    return false;
  };

  // Focus dense instanced khet plots around the active highway/town corridor
  const khetRng = seededRand(9991);
  const medTransforms = [];
  const cropItems = [];

  for (let gx = -650; gx <= 1850; gx += 95) {
    for (let gz = -950; gz <= 950; gz += 95) {
      if (isInsideProtectedZone(gx, gz)) continue;
      medTransforms.push({ x: gx, z: gz - 47.5, sx: 95, sz: 1.8 });
      medTransforms.push({ x: gx - 47.5, z: gz, sx: 1.8, sz: 95 });

      const isGolden = khetRng() > 0.54;
      const density = 3;
      for (let ix = 0; ix < density; ix++) {
        for (let iz = 0; iz < density; iz++) {
          const cx = gx - 28 + ix * 28 + (khetRng() - 0.5) * 9;
          const cz = gz - 28 + iz * 28 + (khetRng() - 0.5) * 9;
          if (minDistToAnyRoad(cx, cz) < 11) continue;
          cropItems.push({ x: cx, z: cz, s: 1.15 + khetRng() * 0.55, golden: isGolden });
        }
      }
    }
  }

  if (medTransforms.length > 0) {
    const medMat = new THREE.MeshStandardMaterial({ color: 0x6f5c45, roughness: 0.98 });
    const medGeo = new THREE.BoxGeometry(1, 0.36, 1);
    const medInst = new THREE.InstancedMesh(medGeo, medMat, medTransforms.length);
    medTransforms.forEach((mt, i) => {
      dummy.position.set(mt.x, 0.16, mt.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(mt.sx, 1, mt.sz);
      dummy.updateMatrix();
      medInst.setMatrixAt(i, dummy.matrix);
    });
    medInst.instanceMatrix.needsUpdate = true;
    medInst.receiveShadow = true;
    mapGroup.add(medInst);
  }

  let cropInst = null;
  if (cropItems.length > 0) {
    const c1 = new THREE.PlaneGeometry(7.2, 1.45);
    c1.translate(0, 0.72, 0);
    const cropMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      side: THREE.DoubleSide,
    });
    cropInst = new THREE.InstancedMesh(c1, cropMat, cropItems.length);
    const greenA = new THREE.Color(0x4a6428);
    const greenB = new THREE.Color(0x5a6f2d);
    const goldA = new THREE.Color(0x8e8242);
    const goldB = new THREE.Color(0xb0964a);
    cropItems.forEach((cp, i) => {
      dummy.position.set(cp.x, 0.0, cp.z);
      dummy.rotation.set(0, (i * 0.7) % Math.PI, 0);
      dummy.scale.set(cp.s, cp.s, cp.s);
      dummy.updateMatrix();
      cropInst.setMatrixAt(i, dummy.matrix);
      cropInst.setColorAt(i, cp.golden ? (i % 2 === 0 ? goldA : goldB) : (i % 2 === 0 ? greenA : greenB));
    });
    cropInst.instanceMatrix.needsUpdate = true;
    mapGroup.add(cropInst);
  }

  // ==================== ORGANIC ALPHA-CUT TREES (FOREST + HIGHWAY AVENUES) ====================
  const treeCandidates = [];
  const tRng = seededRand(2026);

  // 1) Forest trees inside exact GeoJSON natural=wood polygon
  for (const wood of woodPolys) {
    const b = polygonBounds(wood.ring);
    const step = 68;
    for (let x = b.minX; x <= b.maxX; x += step) {
      for (let z = b.minZ; z <= b.maxZ; z += step) {
        const px = x + (tRng() - 0.5) * 34;
        const pz = z + (tRng() - 0.5) * 34;
        if (pointInPolygon(px, pz, wood.ring)) {
          treeCandidates.push({ x: px, z: pz, scale: 0.92 + tRng() * 0.75, rot: tRng() * Math.PI * 2 });
        }
      }
    }
  }

  // 2) Avenue trees lining BOTH sides of NH24, NH730, and SH1
  for (const tp of trafficPaths) {
    if (tp.highway !== 'trunk' && tp.highway !== 'primary') continue;
    const pts = tp.pts;
    const rights = tp.rights;
    let accum = 0;
    const spacing = 64;
    for (let i = 1; i < pts.length; i++) {
      const segLen = dist2D(pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z);
      accum += segLen;
      if (accum < spacing) continue;
      accum = 0;
      const pt = pts[i];
      if (pt.y > 0.6) continue;
      const rt = rights[i];
      const offset = tp.width * 0.5 + 8.8;
      for (const side of [-1, 1]) {
        const tx = pt.x + rt.x * side * offset + (tRng() - 0.5) * 3;
        const tz = pt.z + rt.z * side * offset + (tRng() - 0.5) * 3;
        if (minDistToAnyRoad(tx, tz) < 5.5) continue;
        let inWater = false;
        for (const wp of waterPolys) if (pointInPolygon(tx, tz, wp.ring)) { inWater = true; break; }
        if (inWater) continue;
        treeCandidates.push({ x: tx, z: tz, scale: 0.85 + tRng() * 0.65, rot: tRng() * Math.PI * 2 });
      }
    }
  }

  let trunkInst = null, leafAInst = null, leafBInst = null, treeShadowInst = null;
  if (treeCandidates.length > 0) {
    const count = treeCandidates.length;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.48, 5.4, 6);
    trunkGeo.translate(0, 2.7, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ map: createBarkTexture(maxAniso), roughness: 0.96 });

    const leafGeo = new THREE.PlaneGeometry(7.8, 6.6);
    leafGeo.translate(0, 6.7, 0);
    const leafTexA = createFoliageCutoutTexture(17, maxAniso);
    const leafMatA = new THREE.MeshStandardMaterial({
      map: leafTexA,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.0,
    });

    // Zero-cost soft grounded shadow disc beneath every tree (saves massive shadow-map fill rate!)
    const shCanvas = makeCanvas(64, 64);
    const sctx = shCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    sg.addColorStop(0.0, 'rgba(12, 16, 10, 0.48)');
    sg.addColorStop(0.65, 'rgba(12, 16, 10, 0.18)');
    sg.addColorStop(1.0, 'rgba(12, 16, 10, 0.0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 64, 64);
    const shTex = configureTex(shCanvas, true, 1, 1, 4, false);
    const shGeo = new THREE.PlaneGeometry(8.5, 8.5);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false });

    trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    leafAInst = new THREE.InstancedMesh(leafGeo, leafMatA, count);
    leafBInst = new THREE.InstancedMesh(leafGeo, leafMatA, count);
    treeShadowInst = new THREE.InstancedMesh(shGeo, shMat, count);
    // Keep shadow pass fast (alphaTest leaf shadows enabled only on High quality)
    trunkInst.castShadow = true;
    leafAInst.castShadow = false;
    leafBInst.castShadow = false;

    const palette = [new THREE.Color(0x9fb88a), new THREE.Color(0x88a472), new THREE.Color(0xb2c290)];
    for (let i = 0; i < count; i++) {
      const tc = treeCandidates[i];
      dummy.position.set(tc.x, 0.04, tc.z);
      dummy.scale.set(tc.scale, 1, tc.scale);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      treeShadowInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tc.x, 0, tc.z);
      dummy.scale.set(tc.scale, tc.scale, tc.scale);
      dummy.rotation.set(0, tc.rot, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      leafAInst.setMatrixAt(i, dummy.matrix);

      dummy.rotation.set(0, tc.rot + Math.PI / 2, 0);
      dummy.updateMatrix();
      leafBInst.setMatrixAt(i, dummy.matrix);

      const c = palette[i % palette.length];
      leafAInst.setColorAt(i, c);
      leafBInst.setColorAt(i, c);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    leafAInst.instanceMatrix.needsUpdate = true;
    leafBInst.instanceMatrix.needsUpdate = true;
    treeShadowInst.instanceMatrix.needsUpdate = true;
    mapGroup.add(treeShadowInst, trunkInst, leafAInst, leafBInst);
  }

  // ==================== ELECTRICITY POLES, OVERHEAD WIRES & MILESTONES ====================
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x8f8a82, roughness: 0.92 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1e2228, transparent: true, opacity: 0.65 });
  const msYellowMat = new THREE.MeshStandardMaterial({ color: 0xd9a82b, roughness: 0.72 });
  const msWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe5e0d4, roughness: 0.8 });

  if (nh24North) {
    const pts = subdividePolyline(nh24North.rawPts, 42);
    const poleTops = [];
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      const len = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
      const rx = -(p1.z - p0.z) / len;
      const rz = (p1.x - p0.x) / len;
      const px = p1.x + rx * 7.6;
      const pz = p1.z + rz * 7.6;
      if (i % 3 === 0) {
        const ms = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 0.25), msWhiteMat);
        ms.position.set(p1.x - rx * 6.4, 0.35, p1.z - rz * 6.4);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.26), msYellowMat);
        cap.position.set(p1.x - rx * 6.4, 0.82, p1.z - rz * 6.4);
        mapGroup.add(ms, cap);
      }

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7.6, 6), poleMat);
      pole.position.set(px, 3.8, pz);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.12), steelMat);
      cross.position.set(px, 7.3, pz);
      cross.rotation.y = Math.atan2(rx, rz);
      mapGroup.add(pole, cross);
      poleTops.push(new THREE.Vector3(px, 7.32, pz));
    }

    // Sagging catenary power cables connecting consecutive concrete poles
    for (let i = 0; i < poleTops.length - 1; i++) {
      const a = poleTops[i], b = poleTops[i + 1];
      if (a.distanceTo(b) > 75) continue;
      const curvePts = [];
      for (let s = 0; s <= 6; s++) {
        const t = s / 6;
        const sag = Math.sin(t * Math.PI) * 0.65;
        curvePts.push(new THREE.Vector3(
          a.x + (b.x - a.x) * t,
          a.y + (b.y - a.y) * t - sag,
          a.z + (b.z - a.z) * t
        ));
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curvePts);
      mapGroup.add(new THREE.Line(lineGeo, wireMat));
    }
  }

  // ==================== RAILWAY LEVEL CROSSINGS (ALL 4) & TOLL PLAZA ====================
  const crossingYellowMat = new THREE.MeshStandardMaterial({ color: 0xe3b82b, roughness: 0.6 });
  const crossingDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.7 });
  const railSteelMat = new THREE.MeshStandardMaterial({ color: 0x626770, roughness: 0.35, metalness: 0.8 });
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x4f3e30, roughness: 0.96 });

  for (const lc of levelCrossings) {
    const g = new THREE.Group();
    g.position.set(lc.x, 0.08, lc.z);
    // Steel tracks + wooden sleepers crossing road perpendicular
    for (const ro of [-0.75, 0.75]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(28, 0.09, 0.12), railSteelMat);
      rail.position.set(0, 0.045, ro);
      g.add(rail);
    }
    for (let sx = -12; sx <= 12; sx += 1.4) {
      const sl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 2.5), sleeperMat);
      sl.position.set(sx, 0.03, 0);
      g.add(sl);
    }
    // Yellow-black gates on both sides
    for (const side of [-6.0, 6.0]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.4, 8), steelMat);
      post.position.set(side, 1.7, -2.4);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 4.4), crossingYellowMat);
      bar.position.set(side, 1.25, 0);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 1.1), crossingDarkMat);
      tip.position.set(side, 1.25, -0.7);
      g.add(post, bar, tip);
    }
    mapGroup.add(g);
  }

  for (const tb of tollBooths) {
    const g = new THREE.Group();
    g.position.set(tb.x, 0, tb.z);
    g.rotation.y = Math.PI * 0.42;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(22, 1.1, 8.5), concreteMat);
    canopy.position.set(0, 5.8, 0);
    canopy.castShadow = true;
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(22.4, 0.72, 8.8),
      new THREE.MeshStandardMaterial({ color: 0x086036, roughness: 0.42 })
    );
    fascia.position.set(0, 6.45, 0);
    g.add(canopy, fascia);
    for (const bx of [-6.5, 0, 6.5]) {
      const booth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.8, 3.2), steelMat);
      booth.position.set(bx, 1.4, 0);
      booth.castShadow = true;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 3.2, 8), concreteMat);
      col.position.set(bx, 4.2, 0);
      g.add(booth, col);
    }
    mapGroup.add(g);
  }

  // Pedestrian hotspot anchors (market shops, railway station, level crossings, bus stop)
  const pedestrianAnchors = [
    ...levelCrossings.map((l) => ({ x: l.x + 8, z: l.z + 5 })),
    { x: 55, z: -365 },   // S.S. Honda / Grameen Development Services market
    { x: 68, z: -348 },
    { x: -468, z: 340 },  // Anand Nagar Railway Station approach
    { x: 1320, z: 245 },  // Jungaiya Chauraha roadside bus stop area
    { x: 1362, z: 195 },
    { x: 1300, z: 155 },
  ];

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
            if (s.isBridge && currentY < roadY - 2.4) continue;
            if (!s.isBridge && !s.hasRamp && currentY > roadY + 2.6) continue;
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
                ref: s.ref,
                highway: s.highway,
              };
            }
          }
        }
      }
    }

    if (bestRoad) return bestRoad;
    for (const wp of waterPolys) {
      if (pointInPolygon(x, z, wp.ring)) return { height: -0.06, surface: 'water', isBridge: false, ref: '' };
    }
    for (const rp of residentialPolys) {
      if (pointInPolygon(x, z, rp.ring)) return { height: 0.03, surface: 'residential', isBridge: false, ref: '' };
    }
    for (const wd of woodPolys) {
      if (pointInPolygon(x, z, wd.ring)) return { height: 0.0, surface: 'wood', isBridge: false, ref: '' };
    }
    return { height: 0.0, surface: 'khet', isBridge: false, ref: '' };
  }

  function resolveCollisions(x, z, currentY, carRadius = 1.7) {
    let outX = x, outZ = z, hit = false;
    for (let i = 0; i < buildingColliders.length; i++) {
      const bc = buildingColliders[i], b = bc.bounds;
      if (outX < b.minX - carRadius || outX > b.maxX + carRadius || outZ < b.minZ - carRadius || outZ > b.maxZ + carRadius) continue;
      if (pointInPolygon(outX, outZ, bc.ring)) {
        const dx = outX - bc.center.x, dz = outZ - bc.center.z;
        const len = Math.hypot(dx, dz) || 1;
        outX += (dx / len) * (carRadius * 0.9);
        outZ += (dz / len) * (carRadius * 0.9);
        hit = true;
      }
    }
    const surf = sampleSurfaceAt(outX, outZ, currentY);
    if (surf.isBridge && surf.height > 1.0) {
      const edgeLimit = surf.halfW - 1.35;
      if (surf.dist > edgeLimit) {
        const dx = outX - surf.cx, dz = outZ - surf.cz;
        const len = Math.hypot(dx, dz) || 1;
        outX = surf.cx + (dx / len) * edgeLimit;
        outZ = surf.cz + (dz / len) * edgeLimit;
        hit = true;
      }
    }
    return { x: outX, z: outZ, hit };
  }

  function getNearestRoadPose(x, z) {
    let best = null, bestDist = Infinity;
    for (let i = 0; i < roadSegments.length; i++) {
      const s = roadSegments[i];
      const d = pointToSegDist2D(x, z, s.ax, s.az, s.bx, s.bz);
      if (d.dist < bestDist) { bestDist = d.dist; best = { s, d }; }
    }
    if (!best) return { ...spawnPoint };
    const { s, d } = best;
    return {
      x: d.cx,
      y: s.ay + (s.by - s.ay) * d.t + 0.05,
      z: d.cz,
      yaw: Math.atan2(-(s.bx - s.ax), -(s.bz - s.az)),
    };
  }

  function getLocationLabel(x, z) {
    if (dist2D(x, z, 1345, 0) < 280) return 'NH-24 • Jungaiya Chauraha Flyover';
    if (dist2D(x, z, 0, 0) < 420) return 'Anand Nagar • आनंदनगर';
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
      mat.roughness = isWet ? 0.14 : 0.9;
      mat.metalness = isWet ? 0.5 : 0.06;
      mat.envMapIntensity = isWet ? 2.6 : 0.5;
      mat.color.setHex(isWet ? 0xbec7d2 : 0xffffff);
      mat.needsUpdate = true;
    }
    waterMat.roughness = isWet ? 0.06 : 0.16;
  }

  function setNightMode(isNight) {
    for (const bm of buildingMaterials) bm.emissiveIntensity = isNight ? 1.85 : 0.0;
    for (const sm of signMaterials) sm.emissiveIntensity = isNight ? 0.65 : 0.08;
    lampBulbMat.emissiveIntensity = isNight ? 3.2 : 0.15;
    waterMat.color.setHex(isNight ? 0x0f2530 : 0x2a545d);
  }

  function setQuality(level) {
    const isHigh = level === 'high';
    if (trunkInst && leafAInst && leafBInst) {
      const ratio = level === 'low' ? 0.55 : level === 'medium' ? 0.85 : 1.0;
      const cnt = Math.max(1, Math.floor(treeCandidates.length * ratio));
      trunkInst.count = cnt;
      leafAInst.count = cnt;
      leafBInst.count = cnt;
      if (treeShadowInst) treeShadowInst.count = cnt;
      trunkInst.castShadow = level !== 'low';
      leafAInst.castShadow = isHigh;
      leafBInst.castShadow = isHigh;
    }
    for (const hi of houseInsts) hi.castShadow = isHigh;
    if (cropInst) {
      const ratio = level === 'low' ? 0.5 : level === 'medium' ? 0.8 : 1.0;
      cropInst.count = Math.max(1, Math.floor(cropItems.length * ratio));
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
      buildings: buildingFeatures.length + housePositions.length,
      houses: housePositions.length,
      water: waterPolys.length,
      trees: treeCandidates.length,
      crops: cropItems.length,
      crossings: levelCrossings.length,
    },
    spawnPoint,
    trafficPaths,
    pedestrianAnchors,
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
      towns: placeNodes.filter((n) => n.name),
    },
  };
}
