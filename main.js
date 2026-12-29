import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { loadAnandNagarMap } from './mapLoader.js';
import { VEHICLES, VehicleController } from './vehicles.js';
import { createTrafficSystem } from './traffic.js';
import { CarAudioEngine } from './audio.js';

// ==================== NATURAL CINEMATIC ATMOSPHERE PRESETS ====================
const TIME_PRESETS = {
  golden: {
    sunDir: new THREE.Vector3(-0.76, 0.23, -0.58).normalize(),
    sunColor: 0xffd299,
    sunIntensity: 2.85,
    hemiSky: 0xd9cab4,
    hemiGround: 0x4b4232,
    hemiIntensity: 1.05,
    ambientIntensity: 0.28,
    fogColor: 0xcfb292,
    fogDensity: 0.00058,
    exposure: 1.02,
    skyTop: 0x3b5f88,
    skyMid: 0xb88b68,
    skyHorizon: 0xead0ad,
    sunGlow: 0xffe6ba,
    night: false,
    autoLights: false,
    bloomStrength: 0.24,
  },
  day: {
    sunDir: new THREE.Vector3(0.42, 0.84, -0.34).normalize(),
    sunColor: 0xfff8eb,
    sunIntensity: 2.75,
    hemiSky: 0xbad5ec,
    hemiGround: 0x555e44,
    hemiIntensity: 1.12,
    ambientIntensity: 0.3,
    fogColor: 0xc7d6df,
    fogDensity: 0.00038,
    exposure: 0.96,
    skyTop: 0x3a6f9e,
    skyMid: 0x7ba6c9,
    skyHorizon: 0xd3dde2,
    sunGlow: 0xffffff,
    night: false,
    autoLights: false,
    bloomStrength: 0.16,
  },
  night: {
    sunDir: new THREE.Vector3(-0.4, 0.55, -0.72).normalize(),
    sunColor: 0x9abbe8,
    sunIntensity: 0.82,
    hemiSky: 0x263c68,
    hemiGround: 0x101620,
    hemiIntensity: 0.68,
    ambientIntensity: 0.38,
    fogColor: 0x0f1828,
    fogDensity: 0.00068,
    exposure: 1.18,
    skyTop: 0x040710,
    skyMid: 0x0c172b,
    skyHorizon: 0x1c2c4a,
    sunGlow: 0x93c5fd,
    night: true,
    autoLights: true,
    bloomStrength: 0.42,
  },
};

const QUALITY_CONFIG = {
  low: { pixelRatio: 1.0, shadowSize: 1024, bloom: false },
  medium: { pixelRatio: 1.35, shadowSize: 2048, bloom: true },
  high: { pixelRatio: 2.0, shadowSize: 2048, bloom: true },
};

const CAMERA_MODES = [
  { id: 'chase', label: 'Chase' },
  { id: 'hood', label: 'Bonnet' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'wide', label: 'Wide' },
];

// ==================== PROCEDURAL SKY DOME ====================
function createSkyDome() {
  const geo = new THREE.SphereGeometry(7200, 32, 20);
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x3b5f88) },
    uMidColor: { value: new THREE.Color(0xb88b68) },
    uHorizonColor: { value: new THREE.Color(0xead0ad) },
    uSunColor: { value: new THREE.Color(0xffe6ba) },
    uSunDir: { value: new THREE.Vector3(-0.76, 0.23, -0.58).normalize() },
    uNightMix: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uNightMix;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.25, h));
        col = mix(col, uTopColor, smoothstep(0.2, 0.8, h));

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunAmt, 12.0) * (1.0 - 0.6 * uNightMix);
        float disc = smoothstep(0.9985, 0.9996, sunAmt) * (1.0 - 0.45 * uNightMix);
        col += uSunColor * (halo * 0.42 + disc * 1.25);

        if (uNightMix > 0.2 && dir.y > 0.06) {
          vec3 p = dir * 165.0;
          vec3 cell = floor(p);
          vec3 local = fract(p) - 0.5;
          float h1 = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          if (h1 > 0.9945) {
            float star = smoothstep(0.24, 0.02, length(local));
            col += vec3(0.88, 0.94, 1.0) * star * uNightMix * smoothstep(0.06, 0.28, dir.y);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), uniforms };
}

// ==================== RAIN STREAK PARTICLES ====================
function createRainSystem(scene) {
  const count = 900;
  const positions = new Float32Array(count * 6);
  const meta = [];
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 90;
    const y = Math.random() * 34;
    const z = (Math.random() - 0.5) * 90;
    meta.push({ x, y, z, speed: 24 + Math.random() * 10 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.visible = false;
  lines.frustumCulled = false;
  scene.add(lines);

  return {
    setVisible(v) { lines.visible = Boolean(v); },
    update(dt, center) {
      if (!lines.visible) return;
      const arr = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        const m = meta[i];
        m.y -= m.speed * dt;
        if (m.y < 0) m.y += 34;
        const idx = i * 6;
        arr[idx] = center.x + m.x;
        arr[idx + 1] = center.y + m.y;
        arr[idx + 2] = center.z + m.z;
        arr[idx + 3] = center.x + m.x - 0.15;
        arr[idx + 4] = center.y + m.y - 1.25;
        arr[idx + 5] = center.z + m.z;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

// ==================== DOM REFERENCES ====================
const canvas = document.getElementById('game-canvas');
const startOverlay = document.getElementById('start-overlay');
const startBtn = document.getElementById('start-btn');
const loadingStatus = document.getElementById('loading-status');
const hudLayer = document.getElementById('hud');
const minimapCanvas = document.getElementById('minimap-canvas');
const minimapCtx = minimapCanvas.getContext('2d');
const locationLabel = document.getElementById('location-label');
const vehicleNameLabel = document.getElementById('vehicle-name-label');
const surfaceLabel = document.getElementById('surface-label');
const fpsLabel = document.getElementById('fps-label');
const cameraLabel = document.getElementById('camera-label');
const speedValue = document.getElementById('speed-value');
const gearValue = document.getElementById('gear-value');
const rpmBarFill = document.getElementById('rpm-bar-fill');
const hudToast = document.getElementById('hud-toast');

const btnCamera = document.getElementById('btn-camera');
const btnLights = document.getElementById('btn-lights');
const btnHorn = document.getElementById('btn-horn');
const btnReset = document.getElementById('btn-reset');
const btnSettings = document.getElementById('btn-settings');

const steerButtonsWrap = document.getElementById('steer-buttons');
const steerWheelWrap = document.getElementById('steer-wheel-wrap');
const steerWheelEl = document.getElementById('steer-wheel');
const btnLeft = document.getElementById('btn-left');
const btnRight = document.getElementById('btn-right');
const btnGas = document.getElementById('btn-gas');
const btnBrake = document.getElementById('btn-brake');

const settingsDialog = document.getElementById('settings-dialog');
const toggleWetRoads = document.getElementById('toggle-wet-roads');
const toggleAudio = document.getElementById('toggle-audio');

// ==================== GAME STATE ====================
const state = {
  started: false,
  selectedCar: 'm5',
  cameraIndex: 0,
  timeOfDay: 'golden',
  wetRoads: false,
  quality: 'medium',
  controlStyle: 'buttons',
  headlightsOn: false,
};

const input = {
  keys: new Set(),
  touchLeft: false,
  touchRight: false,
  touchGas: false,
  touchBrake: false,
  wheelSteer: 0,
  hornHeld: false,
};

let toastTimer = null;
function showToast(msg) {
  hudToast.textContent = msg;
  hudToast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hudToast.classList.remove('is-visible'), 2000);
}

// ==================== THREE.JS SCENE & POST-PROCESSING ====================
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
} catch (e) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
}
const maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 8);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = TIME_PRESETS.golden.exposure;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(TIME_PRESETS.golden.fogColor, TIME_PRESETS.golden.fogDensity);

// Increased near plane (0.6) & trimmed far (8500) vastly improve depth precision so roads never clip terrain!
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.6, 8500);

let composer = null;
let bloomPass = { enabled: false, strength: 0.24, resolution: new THREE.Vector2(window.innerWidth, window.innerHeight) };
try {
  composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth / 2)), Math.max(1, Math.floor(window.innerHeight / 2))),
    0.24,
    0.48,
    0.94 // High threshold: subtle bloom strictly on lamps, headlights & brake lights
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);
} catch (err) {
  console.warn('Post-processing disabled, using direct renderer:', err);
  composer = null;
  bloomPass.enabled = false;
}

const sky = createSkyDome();
scene.add(sky.mesh);

const hemiLight = new THREE.HemisphereLight(0xd9cab4, 0x4b4232, 1.05);
scene.add(hemiLight);

const ambientFill = new THREE.AmbientLight(0xdce6f5, 0.28);
scene.add(ambientFill);

// One low Golden Hour directional sun casting crisp 2048x2048 PCFSoftShadowMap shadows
const sunLight = new THREE.DirectionalLight(0xffd299, 2.85);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 340;
const shadowBound = 72;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
sunLight.shadow.bias = -0.0012;
sunLight.shadow.normalBias = 0.24;
scene.add(sunLight);
scene.add(sunLight.target);

let pmrem = null;
let currentEnvRT = null;
try {
  pmrem = new THREE.PMREMGenerator(renderer);
} catch (err) {
  console.warn('PMREMGenerator unavailable:', err);
}
function rebuildEnvMap() {
  if (!pmrem) return;
  try {
    const envScene = new THREE.Scene();
    const envSky = createSkyDome();
    envSky.uniforms.uTopColor.value.copy(sky.uniforms.uTopColor.value);
    envSky.uniforms.uMidColor.value.copy(sky.uniforms.uMidColor.value);
    envSky.uniforms.uHorizonColor.value.copy(sky.uniforms.uHorizonColor.value);
    envSky.uniforms.uSunColor.value.copy(sky.uniforms.uSunColor.value);
    envSky.uniforms.uSunDir.value.copy(sky.uniforms.uSunDir.value);
    envSky.uniforms.uNightMix.value = sky.uniforms.uNightMix.value;
    envScene.add(envSky.mesh);

    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = currentEnvRT.texture;
  } catch (err) {
    console.warn('Skipped env map rebuild:', err);
  }
}

const rainSystem = createRainSystem(scene);
const audio = new CarAudioEngine();
let mapApi = null;
let trafficSys = null;
let vehicleCtrl = null;
let heroAngle = 0.55;
const camSmoothPos = new THREE.Vector3();
const camSmoothLook = new THREE.Vector3();
let camInit = false;

// ==================== APPLY SETTINGS ====================
function applyAtmosphere(presetKey) {
  state.timeOfDay = presetKey;
  const p = TIME_PRESETS[presetKey] || TIME_PRESETS.golden;

  sunLight.color.setHex(p.sunColor);
  sunLight.intensity = p.sunIntensity;
  hemiLight.color.setHex(p.hemiSky);
  hemiLight.groundColor.setHex(p.hemiGround);
  hemiLight.intensity = p.hemiIntensity;
  ambientFill.intensity = p.ambientIntensity;
  scene.fog.color.setHex(p.fogColor);
  scene.fog.density = p.fogDensity;
  renderer.toneMappingExposure = p.exposure;

  sky.uniforms.uTopColor.value.setHex(p.skyTop);
  sky.uniforms.uMidColor.value.setHex(p.skyMid);
  sky.uniforms.uHorizonColor.value.setHex(p.skyHorizon);
  sky.uniforms.uSunColor.value.setHex(p.sunGlow);
  sky.uniforms.uSunDir.value.copy(p.sunDir);
  sky.uniforms.uNightMix.value = p.night ? 1.0 : 0.0;

  bloomPass.strength = p.bloomStrength;
  rebuildEnvMap();

  if (mapApi) mapApi.setNightMode(p.night);
  if (trafficSys) trafficSys.setNightMode(p.night);
  if (vehicleCtrl) {
    if (p.autoLights) setHeadlights(true);
    else if (!state.headlightsOn) setHeadlights(false);
  }
}

function applyQuality(level) {
  state.quality = level;
  const q = QUALITY_CONFIG[level] || QUALITY_CONFIG.medium;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  sunLight.shadow.mapSize.set(q.shadowSize, q.shadowSize);
  if (sunLight.shadow.map) {
    sunLight.shadow.map.dispose();
    sunLight.shadow.map = null;
  }
  bloomPass.enabled = Boolean(composer && q.bloom);
  if (mapApi) mapApi.setQuality(level);
}

function setHeadlights(on) {
  state.headlightsOn = Boolean(on);
  btnLights.setAttribute('aria-pressed', String(state.headlightsOn));
  if (vehicleCtrl) vehicleCtrl.setHeadlights(state.headlightsOn);
}

function setControlStyle(style) {
  state.controlStyle = style;
  const useWheel = style === 'wheel';
  steerButtonsWrap.hidden = useWheel;
  steerWheelWrap.hidden = !useWheel;
  input.wheelSteer = 0;
  steerWheelEl.style.transform = 'rotate(0deg)';
}

function cycleCamera() {
  state.cameraIndex = (state.cameraIndex + 1) % CAMERA_MODES.length;
  const mode = CAMERA_MODES[state.cameraIndex];
  cameraLabel.textContent = mode.label;
  audio.playClick(540);
  camInit = false;
  showToast(`Camera: ${mode.label}`);
}

function resetCarToRoad() {
  if (!vehicleCtrl || !mapApi) return;
  const pose = mapApi.getNearestRoadPose(vehicleCtrl.pos.x, vehicleCtrl.pos.z);
  vehicleCtrl.placeAt(pose);
  camInit = false;
  audio.playClick(420);
  showToast('BMW M5 reset onto nearest road');
}

// ==================== MINI-MAP RADAR RENDERER ====================
function renderMiniMap(x, z, yaw) {
  if (!mapApi) return;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const half = w / 2;
  const scale = 0.145;

  minimapCtx.clearRect(0, 0, w, h);
  minimapCtx.save();
  minimapCtx.beginPath();
  minimapCtx.arc(half, half, half - 2, 0, Math.PI * 2);
  minimapCtx.clip();

  minimapCtx.fillStyle = 'rgba(10, 17, 28, 0.92)';
  minimapCtx.fillRect(0, 0, w, h);

  minimapCtx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  minimapCtx.lineWidth = 1;
  minimapCtx.beginPath();
  minimapCtx.arc(half, half, half * 0.52, 0, Math.PI * 2);
  minimapCtx.stroke();

  const toMapX = (wx) => half + (wx - x) * scale;
  const toMapY = (wz) => half + (wz - z) * scale;

  const { woods, water, buildings, roads } = mapApi.miniMapData;

  minimapCtx.fillStyle = 'rgba(42, 92, 48, 0.55)';
  for (const ring of woods) {
    minimapCtx.beginPath();
    ring.forEach((p, i) => (i === 0 ? minimapCtx.moveTo(toMapX(p.x), toMapY(p.z)) : minimapCtx.lineTo(toMapX(p.x), toMapY(p.z))));
    minimapCtx.closePath();
    minimapCtx.fill();
  }

  minimapCtx.fillStyle = 'rgba(56, 160, 210, 0.58)';
  for (const ring of water) {
    minimapCtx.beginPath();
    ring.forEach((p, i) => (i === 0 ? minimapCtx.moveTo(toMapX(p.x), toMapY(p.z)) : minimapCtx.lineTo(toMapX(p.x), toMapY(p.z))));
    minimapCtx.closePath();
    minimapCtx.fill();
  }

  for (const r of roads) {
    minimapCtx.beginPath();
    r.pts.forEach((p, i) => (i === 0 ? minimapCtx.moveTo(toMapX(p.x), toMapY(p.z)) : minimapCtx.lineTo(toMapX(p.x), toMapY(p.z))));
    if (r.isBridge) {
      minimapCtx.strokeStyle = '#fbbf24';
      minimapCtx.lineWidth = 4.2;
    } else if (r.highway === 'trunk') {
      minimapCtx.strokeStyle = '#e2e8f0';
      minimapCtx.lineWidth = 2.8;
    } else if (r.highway === 'primary') {
      minimapCtx.strokeStyle = '#cbd5e1';
      minimapCtx.lineWidth = 2.1;
    } else {
      minimapCtx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
      minimapCtx.lineWidth = 1.4;
    }
    minimapCtx.stroke();
  }

  minimapCtx.fillStyle = 'rgba(245, 158, 11, 0.75)';
  for (const ring of buildings) {
    minimapCtx.beginPath();
    ring.forEach((p, i) => (i === 0 ? minimapCtx.moveTo(toMapX(p.x), toMapY(p.z)) : minimapCtx.lineTo(toMapX(p.x), toMapY(p.z))));
    minimapCtx.closePath();
    minimapCtx.fill();
  }

  minimapCtx.translate(half, half);
  minimapCtx.rotate(-yaw);
  minimapCtx.fillStyle = '#f59e0b';
  minimapCtx.strokeStyle = '#0b0f17';
  minimapCtx.lineWidth = 1.8;
  minimapCtx.beginPath();
  minimapCtx.moveTo(0, -10);
  minimapCtx.lineTo(7, 8);
  minimapCtx.lineTo(0, 4);
  minimapCtx.lineTo(-7, 8);
  minimapCtx.closePath();
  minimapCtx.fill();
  minimapCtx.stroke();

  minimapCtx.restore();
}

// ==================== CAMERA CONTROLLER ====================
const tmpWorldPos = new THREE.Vector3();
const tmpWorldLook = new THREE.Vector3();

function updateCamera(dt) {
  if (!vehicleCtrl) return;

  if (!state.started) {
    // Showcase hero 3/4 orbit around the Chalk-Grey BMW M5 Competition
    heroAngle += dt * 0.14;
    const dist = 7.4;
    const cp = vehicleCtrl.pos;
    const ang = vehicleCtrl.yaw + Math.PI * 0.25 + Math.sin(heroAngle) * 0.55;
    camera.position.set(
      cp.x + Math.sin(ang) * dist,
      cp.y + 1.9,
      cp.z + Math.cos(ang) * dist
    );
    camera.lookAt(cp.x, cp.y + 0.85, cp.z);
    return;
  }

  const mode = CAMERA_MODES[state.cameraIndex].id;
  const sp = vehicleCtrl.spec;
  const root = vehicleCtrl.rig.root;
  root.updateMatrixWorld();

  if (mode === 'chase') {
    const speedPull = Math.min(2.2, vehicleCtrl.speedKmh * 0.01);
    tmpWorldPos.set(sp.chaseOffset.x, sp.chaseOffset.y, sp.chaseOffset.z + speedPull).applyMatrix4(root.matrixWorld);
    tmpWorldLook.set(0, sp.chaseLookY, -8.5).applyMatrix4(root.matrixWorld);
    const lerp = Math.min(1, dt * 7.8);
    if (!camInit) {
      camSmoothPos.copy(tmpWorldPos);
      camSmoothLook.copy(tmpWorldLook);
      camInit = true;
    } else {
      camSmoothPos.lerp(tmpWorldPos, lerp);
      camSmoothLook.lerp(tmpWorldLook, Math.min(1, dt * 11));
    }
    camera.position.copy(camSmoothPos);
    camera.lookAt(camSmoothLook);
    camera.fov = 58 + Math.min(9, vehicleCtrl.speedKmh * 0.038);
    camera.updateProjectionMatrix();
  } else if (mode === 'wide') {
    tmpWorldPos.set(0, 7.6, 15.6).applyMatrix4(root.matrixWorld);
    tmpWorldLook.set(0, 1.4, -10).applyMatrix4(root.matrixWorld);
    const lerp = Math.min(1, dt * 5.2);
    if (!camInit) {
      camSmoothPos.copy(tmpWorldPos);
      camSmoothLook.copy(tmpWorldLook);
      camInit = true;
    } else {
      camSmoothPos.lerp(tmpWorldPos, lerp);
      camSmoothLook.lerp(tmpWorldLook, Math.min(1, dt * 8));
    }
    camera.position.copy(camSmoothPos);
    camera.lookAt(camSmoothLook);
    camera.fov = 56;
    camera.updateProjectionMatrix();
  } else if (mode === 'hood') {
    tmpWorldPos.copy(sp.hoodOffset).applyMatrix4(vehicleCtrl.rig.body.matrixWorld);
    tmpWorldLook.set(0, sp.hoodOffset.y - 0.1, -24).applyMatrix4(vehicleCtrl.rig.body.matrixWorld);
    camera.position.copy(tmpWorldPos);
    camera.lookAt(tmpWorldLook);
    camera.fov = 66;
    camera.updateProjectionMatrix();
  } else if (mode === 'cockpit') {
    tmpWorldPos.copy(sp.cockpitOffset).applyMatrix4(vehicleCtrl.rig.body.matrixWorld);
    tmpWorldLook.copy(sp.cockpitLook).applyMatrix4(vehicleCtrl.rig.body.matrixWorld);
    camera.position.copy(tmpWorldPos);
    camera.lookAt(tmpWorldLook);
    camera.fov = 70;
    camera.updateProjectionMatrix();
  }
}

function updateSunFollow() {
  if (!vehicleCtrl) return;
  const p = TIME_PRESETS[state.timeOfDay] || TIME_PRESETS.golden;
  const cp = vehicleCtrl.pos;
  sky.mesh.position.set(cp.x, 0, cp.z);
  sunLight.target.position.set(cp.x, cp.y, cp.z);
  sunLight.position.set(
    cp.x + p.sunDir.x * 165,
    cp.y + p.sunDir.y * 165,
    cp.z + p.sunDir.z * 165
  );
}

// ==================== INPUT BINDINGS ====================
function bindHoldButton(btn, keyName) {
  const down = (e) => {
    e.preventDefault();
    audio.unlock();
    input[keyName] = true;
    btn.classList.add('is-pressed');
  };
  const up = () => {
    input[keyName] = false;
    btn.classList.remove('is-pressed');
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
}

bindHoldButton(btnLeft, 'touchLeft');
bindHoldButton(btnRight, 'touchRight');
bindHoldButton(btnGas, 'touchGas');
bindHoldButton(btnBrake, 'touchBrake');

const hornStart = (e) => {
  e.preventDefault();
  audio.unlock();
  input.hornHeld = true;
  btnHorn.classList.add('is-active');
  audio.setHorn(true);
};
const hornStop = () => {
  input.hornHeld = false;
  btnHorn.classList.remove('is-active');
  audio.setHorn(false);
};
btnHorn.addEventListener('pointerdown', hornStart);
btnHorn.addEventListener('pointerup', hornStop);
btnHorn.addEventListener('pointercancel', hornStop);
btnHorn.addEventListener('pointerleave', hornStop);

let wheelDragging = false;
let wheelStartAngle = 0;
let wheelCurrentDeg = 0;

function getPointerAngle(e) {
  const rect = steerWheelEl.getBoundingClientRect();
  return Math.atan2(e.clientY - (rect.top + rect.height / 2), e.clientX - (rect.left + rect.width / 2));
}

steerWheelEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  wheelDragging = true;
  steerWheelEl.setPointerCapture(e.pointerId);
  wheelStartAngle = getPointerAngle(e) - (wheelCurrentDeg * Math.PI) / 180;
});

steerWheelEl.addEventListener('pointermove', (e) => {
  if (!wheelDragging) return;
  let deg = ((getPointerAngle(e) - wheelStartAngle) * 180) / Math.PI;
  while (deg > 180) deg -= 360;
  while (deg < -180) deg += 360;
  wheelCurrentDeg = THREE.MathUtils.clamp(deg, -110, 110);
  input.wheelSteer = -wheelCurrentDeg / 110;
  steerWheelEl.style.transform = `rotate(${wheelCurrentDeg}deg)`;
  steerWheelEl.setAttribute('aria-valuenow', String(Math.round(-input.wheelSteer * 100)));
});

const releaseWheel = () => { wheelDragging = false; };
steerWheelEl.addEventListener('pointerup', releaseWheel);
steerWheelEl.addEventListener('pointercancel', releaseWheel);

window.addEventListener('keydown', (e) => {
  if (settingsDialog.open) return;
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
  input.keys.add(code);
  if (!state.started || e.repeat) return;
  if (code === 'KeyC') cycleCamera();
  else if (code === 'KeyL') {
    setHeadlights(!state.headlightsOn);
    showToast(`Headlights ${state.headlightsOn ? 'ON' : 'OFF'}`);
    audio.playClick(state.headlightsOn ? 680 : 420);
  } else if (code === 'KeyR') resetCarToRoad();
  else if (code === 'KeyH') {
    audio.unlock();
    audio.setHorn(true);
    btnHorn.classList.add('is-active');
  }
});

window.addEventListener('keyup', (e) => {
  input.keys.delete(e.code);
  if (e.code === 'KeyH' && !input.hornHeld) {
    audio.setHorn(false);
    btnHorn.classList.remove('is-active');
  }
});

btnCamera.addEventListener('click', () => { audio.unlock(); cycleCamera(); });
btnLights.addEventListener('click', () => {
  audio.unlock();
  setHeadlights(!state.headlightsOn);
  showToast(`Headlights ${state.headlightsOn ? 'ON' : 'OFF'}`);
  audio.playClick(state.headlightsOn ? 680 : 420);
});
btnReset.addEventListener('click', () => { audio.unlock(); resetCarToRoad(); });

if (!('commandForElement' in HTMLButtonElement.prototype)) {
  btnSettings.addEventListener('click', () => {
    if (!settingsDialog.open) settingsDialog.showModal();
  });
}

if (!('closedBy' in HTMLDialogElement.prototype)) {
  let pressedOutside = false;
  const isOutside = (e) => {
    const r = settingsDialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  settingsDialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e); });
  settingsDialog.addEventListener('pointerup', (e) => { if (pressedOutside && isOutside(e)) settingsDialog.close(); });
}

document.querySelectorAll('.segmented-row').forEach((row) => {
  const key = row.dataset.setting;
  row.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    audio.unlock();
    audio.playClick(580);
    row.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const val = btn.dataset.value;
    if (key === 'controlStyle') setControlStyle(val);
    else if (key === 'timeOfDay') applyAtmosphere(val);
    else if (key === 'quality') applyQuality(val);
  });
});

toggleWetRoads.addEventListener('change', () => {
  state.wetRoads = toggleWetRoads.checked;
  if (mapApi) mapApi.setWetness(state.wetRoads);
  rainSystem.setVisible(state.wetRoads);
  showToast(state.wetRoads ? 'Wet roads & rain ON' : 'Dry road restored');
});

toggleAudio.addEventListener('change', () => {
  audio.unlock();
  audio.setEnabled(toggleAudio.checked);
});

startBtn.addEventListener('click', () => {
  if (!mapApi || !vehicleCtrl) return;
  audio.unlock();
  audio.playClick(640);
  state.started = true;
  startOverlay.classList.add('is-hidden');
  hudLayer.hidden = false;
  camInit = false;
  showToast('BMW M5 Competition ready — Drive safe on NH-24!');
});

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) {
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  }
});

// ==================== BOOT & MAIN LOOP ====================
function gatherInput() {
  const k = input.keys;
  let steer = 0;
  if (k.has('ArrowLeft') || k.has('KeyA') || input.touchLeft) steer += 1;
  if (k.has('ArrowRight') || k.has('KeyD') || input.touchRight) steer -= 1;
  if (state.controlStyle === 'wheel' && Math.abs(input.wheelSteer) > 0.01) steer = input.wheelSteer;
  return {
    steer,
    throttle: k.has('ArrowUp') || k.has('KeyW') || input.touchGas,
    brake: k.has('ArrowDown') || k.has('KeyS') || k.has('Space') || input.touchBrake,
  };
}

let lastTime = performance.now();
let lastLocUpdate = 0;
let fpsFrames = 0;
let fpsTimer = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.max(0.001, (now - lastTime) / 1000);
  const dt = Math.min(0.05, rawDt);
  lastTime = now;

  fpsFrames++;
  fpsTimer += rawDt;
  if (fpsTimer >= 0.5) {
    const fps = Math.round(fpsFrames / fpsTimer);
    if (fpsLabel) fpsLabel.textContent = `${fps} FPS`;
    fpsFrames = 0;
    fpsTimer = 0;
  }

  if (!wheelDragging && Math.abs(wheelCurrentDeg) > 0.2) {
    wheelCurrentDeg *= Math.exp(-9.5 * dt);
    if (Math.abs(wheelCurrentDeg) < 0.25) wheelCurrentDeg = 0;
    input.wheelSteer = -wheelCurrentDeg / 110;
    steerWheelEl.style.transform = `rotate(${wheelCurrentDeg.toFixed(1)}deg)`;
  }

  if (mapApi) mapApi.update(dt);
  if (trafficSys) trafficSys.update(dt, vehicleCtrl ? vehicleCtrl.pos : null);

  if (vehicleCtrl) {
    rainSystem.update(dt, vehicleCtrl.pos);
    const driveInput = state.started && !settingsDialog.open
      ? gatherInput()
      : { steer: 0, throttle: false, brake: false };

    const tel = vehicleCtrl.update(dt, driveInput, mapApi, trafficSys);
    audio.update({
      speedKmh: tel.speedKmh,
      rpmNorm: tel.rpmNorm,
      throttle: tel.throttle,
      slip: tel.slip,
      braking: tel.braking,
      offroad: tel.offroad,
      active: state.started && !settingsDialog.open,
    });

    if (state.started) {
      speedValue.textContent = String(Math.round(tel.speedKmh));
      gearValue.textContent = tel.gear;
      rpmBarFill.style.width = `${Math.round(Math.max(6, Math.min(100, tel.rpmNorm * 100)))}%`;
      surfaceLabel.textContent = tel.surface.toUpperCase();
      renderMiniMap(vehicleCtrl.pos.x, vehicleCtrl.pos.z, vehicleCtrl.yaw);

      if (now - lastLocUpdate > 650) {
        locationLabel.textContent = mapApi.getLocationLabel(vehicleCtrl.pos.x, vehicleCtrl.pos.z);
        lastLocUpdate = now;
      }
    }
  }

  updateSunFollow();
  updateCamera(dt);

  if (composer && bloomPass.enabled) composer.render();
  else renderer.render(scene, camera);
}

async function init() {
  startBtn.disabled = true;
  try {
    loadingStatus.textContent = 'Loading anandnagar_map.geojson…';
    mapApi = await loadAnandNagarMap(scene, './anandnagar_map.geojson', { maxAnisotropy });

    loadingStatus.textContent = 'Spawning traffic, pedestrians & lighting…';
    trafficSys = createTrafficSystem(scene, mapApi);
    applyAtmosphere('golden');
    applyQuality('medium');

    vehicleCtrl = new VehicleController(scene, 'm5');
    vehicleCtrl.placeAt(mapApi.spawnPoint);
    vehicleNameLabel.textContent = VEHICLES.m5.shortName;
    audio.setProfile('sports');

    loadingStatus.textContent = `Loaded real map: ${mapApi.stats.roads} roads • ${mapApi.stats.bridges} bridges • ${mapApi.stats.buildings} buildings/houses • ${mapApi.stats.trees} trees • ${trafficSys.count.vehicles} AI vehicles • ${trafficSys.count.pedestrians} people`;
    startBtn.disabled = false;
    window.__NH24_READY__ = true;
  } catch (err) {
    console.error(err);
    loadingStatus.style.color = '#fca5a5';
    loadingStatus.textContent = `Error loading map: ${err.message}`;
  }
}

init();
requestAnimationFrame(animate);
