import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { loadAnandNagarMap } from './mapLoader.js';
import { VEHICLES, VEHICLE_ORDER, VehicleController } from './vehicles.js';
import { CarAudioEngine } from './audio.js';

// ==================== TIME / ATMOSPHERE PRESETS ====================
const TIME_PRESETS = {
  golden: {
    sunDir: new THREE.Vector3(-0.78, 0.25, -0.56).normalize(),
    sunColor: 0xffc67d,
    sunIntensity: 3.1,
    hemiSky: 0xffe0b2,
    hemiGround: 0x4f4434,
    hemiIntensity: 1.05,
    fogColor: 0xdca778,
    fogDensity: 0.00055,
    exposure: 1.05,
    skyTop: 0x264878,
    skyMid: 0xc27a57,
    skyHorizon: 0xf7c582,
    sunGlow: 0xffe4ad,
    night: false,
    autoLights: false,
    bloomStrength: 0.36,
  },
  day: {
    sunDir: new THREE.Vector3(0.45, 0.82, -0.35).normalize(),
    sunColor: 0xfff8e7,
    sunIntensity: 2.9,
    hemiSky: 0xaed8ff,
    hemiGround: 0x5c6449,
    hemiIntensity: 1.15,
    fogColor: 0xc6dff2,
    fogDensity: 0.00036,
    exposure: 0.98,
    skyTop: 0x1e64b7,
    skyMid: 0x6baae3,
    skyHorizon: 0xdbeeff,
    sunGlow: 0xffffff,
    night: false,
    autoLights: false,
    bloomStrength: 0.22,
  },
  night: {
    sunDir: new THREE.Vector3(-0.4, 0.55, -0.72).normalize(),
    sunColor: 0xa4c8ff,
    sunIntensity: 0.92,
    hemiSky: 0x2a4578,
    hemiGround: 0x111826,
    hemiIntensity: 0.78,
    fogColor: 0x0f1a2e,
    fogDensity: 0.00062,
    exposure: 1.24,
    skyTop: 0x040710,
    skyMid: 0x0c172b,
    skyHorizon: 0x1d2f4f,
    sunGlow: 0x93c5fd,
    night: true,
    autoLights: true,
    bloomStrength: 0.6,
  },
};

const QUALITY_CONFIG = {
  low: { pixelRatio: 1.0, shadowSize: 512, bloom: false },
  medium: { pixelRatio: 1.35, shadowSize: 1024, bloom: true },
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
  const geo = new THREE.SphereGeometry(18000, 32, 20);
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x264878) },
    uMidColor: { value: new THREE.Color(0xc27a57) },
    uHorizonColor: { value: new THREE.Color(0xf7c582) },
    uSunColor: { value: new THREE.Color(0xffe4ad) },
    uSunDir: { value: new THREE.Vector3(-0.78, 0.25, -0.56).normalize() },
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
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        col = mix(col, uTopColor, smoothstep(0.18, 0.78, h));

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunAmt, 10.0) * (1.0 - 0.55 * uNightMix);
        float disc = smoothstep(0.9985, 0.9996, sunAmt) * (1.0 - 0.4 * uNightMix);
        col += uSunColor * (halo * 0.48 + disc * 1.45);

        // Crisp pinpoint stars at night (3D cell avoids horizon stretching)
        if (uNightMix > 0.2 && dir.y > 0.06) {
          vec3 p = dir * 165.0;
          vec3 cell = floor(p);
          vec3 local = fract(p) - 0.5;
          float h1 = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          if (h1 > 0.9945) {
            float d = length(local);
            float star = smoothstep(0.24, 0.02, d);
            col += vec3(0.88, 0.94, 1.0) * star * uNightMix * smoothstep(0.06, 0.28, dir.y) * 1.1;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), uniforms };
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
const cameraLabel = document.getElementById('camera-label');
const speedValue = document.getElementById('speed-value');
const gearValue = document.getElementById('gear-value');
const rpmBarFill = document.getElementById('rpm-bar-fill');
const hudToast = document.getElementById('hud-toast');

const btnSwitchCar = document.getElementById('btn-switch-car');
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
  selectedCar: 'thar',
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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = TIME_PRESETS.golden.exposure;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(TIME_PRESETS.golden.fogColor, TIME_PRESETS.golden.fogDensity);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, 22000);

let composer = null;
let bloomPass = { enabled: false, strength: 0.36, resolution: new THREE.Vector2(window.innerWidth, window.innerHeight) };
try {
  composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.36,
    0.55,
    0.88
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

// Lighting & Sky
const sky = createSkyDome();
scene.add(sky.mesh);

const hemiLight = new THREE.HemisphereLight(0xffe0b2, 0x4f4434, 1.15);
scene.add(hemiLight);

const ambientFill = new THREE.AmbientLight(0xdce8ff, 0.34);
scene.add(ambientFill);

const sunLight = new THREE.DirectionalLight(0xffc67d, 3.1);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 340;
const shadowBound = 68;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
sunLight.shadow.bias = -0.0014;
sunLight.shadow.normalBias = 0.28;
scene.add(sunLight);
scene.add(sunLight.target);

// PMREM Environment map baked from our procedural sky dome (fault-tolerant)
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

const audio = new CarAudioEngine();
let mapApi = null;
let vehicleCtrl = null;
let heroAngle = 0.45;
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
  ambientFill.intensity = p.night ? 0.4 : 0.28;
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
  if (vehicleCtrl) {
    if (p.autoLights) {
      setHeadlights(true);
    } else if (!state.headlightsOn) {
      setHeadlights(false);
    }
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

function cycleVehicle() {
  if (!vehicleCtrl) return;
  const idx = VEHICLE_ORDER.indexOf(vehicleCtrl.currentId);
  const nextId = VEHICLE_ORDER[(idx + 1) % VEHICLE_ORDER.length];
  const spec = vehicleCtrl.switchVehicle(nextId);
  state.selectedCar = nextId;
  audio.setProfile(spec.audioProfile);
  audio.playClick(620);
  vehicleNameLabel.textContent = spec.shortName;
  showToast(`Switched to ${spec.name}`);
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
  showToast('Car reset onto nearest road');
}

// ==================== MINI-MAP RADAR RENDERER ====================
function renderMiniMap(x, z, yaw) {
  if (!mapApi) return;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const half = w / 2;
  const scale = 0.145; // meters -> pixels (shows ~620m radius around car!)

  minimapCtx.clearRect(0, 0, w, h);
  minimapCtx.save();
  minimapCtx.beginPath();
  minimapCtx.arc(half, half, half - 2, 0, Math.PI * 2);
  minimapCtx.clip();

  // Radar background
  minimapCtx.fillStyle = 'rgba(10, 17, 28, 0.92)';
  minimapCtx.fillRect(0, 0, w, h);

  // Subtle range ring
  minimapCtx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  minimapCtx.lineWidth = 1;
  minimapCtx.beginPath();
  minimapCtx.arc(half, half, half * 0.52, 0, Math.PI * 2);
  minimapCtx.stroke();

  const toMapX = (wx) => half + (wx - x) * scale;
  const toMapY = (wz) => half + (wz - z) * scale;

  const { woods, water, buildings, roads } = mapApi.miniMapData;

  // Woods
  minimapCtx.fillStyle = 'rgba(34, 92, 48, 0.55)';
  for (const ring of woods) {
    minimapCtx.beginPath();
    ring.forEach((p, i) => {
      if (i === 0) minimapCtx.moveTo(toMapX(p.x), toMapY(p.z));
      else minimapCtx.lineTo(toMapX(p.x), toMapY(p.z));
    });
    minimapCtx.closePath();
    minimapCtx.fill();
  }

  // Water ponds
  minimapCtx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  for (const ring of water) {
    minimapCtx.beginPath();
    ring.forEach((p, i) => {
      if (i === 0) minimapCtx.moveTo(toMapX(p.x), toMapY(p.z));
      else minimapCtx.lineTo(toMapX(p.x), toMapY(p.z));
    });
    minimapCtx.closePath();
    minimapCtx.fill();
  }

  // Roads
  for (const r of roads) {
    minimapCtx.beginPath();
    r.pts.forEach((p, i) => {
      if (i === 0) minimapCtx.moveTo(toMapX(p.x), toMapY(p.z));
      else minimapCtx.lineTo(toMapX(p.x), toMapY(p.z));
    });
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

  // Exact GeoJSON Buildings
  minimapCtx.fillStyle = 'rgba(245, 158, 11, 0.75)';
  for (const ring of buildings) {
    minimapCtx.beginPath();
    ring.forEach((p, i) => {
      if (i === 0) minimapCtx.moveTo(toMapX(p.x), toMapY(p.z));
      else minimapCtx.lineTo(toMapX(p.x), toMapY(p.z));
    });
    minimapCtx.closePath();
    minimapCtx.fill();
  }

  // Player directional arrow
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
    // Slow scenic hero orbit around the car on NH-24
    heroAngle += dt * 0.14;
    const dist = 8.4;
    const cp = vehicleCtrl.pos;
    const ang = vehicleCtrl.yaw + Math.PI * 0.78 + Math.sin(heroAngle) * 0.45;
    camera.position.set(
      cp.x + Math.sin(ang) * dist,
      cp.y + 2.55,
      cp.z + Math.cos(ang) * dist
    );
    camera.lookAt(cp.x - Math.sin(vehicleCtrl.yaw) * 4.5, cp.y + 1.45, cp.z - Math.cos(vehicleCtrl.yaw) * 4.5);
    return;
  }

  const mode = CAMERA_MODES[state.cameraIndex].id;
  const sp = vehicleCtrl.spec;
  const root = vehicleCtrl.rig.root;
  root.updateMatrixWorld();

  if (mode === 'chase') {
    const speedPull = Math.min(2.6, vehicleCtrl.speedKmh * 0.011);
    tmpWorldPos.set(sp.chaseOffset.x, sp.chaseOffset.y, sp.chaseOffset.z + speedPull).applyMatrix4(root.matrixWorld);
    tmpWorldLook.set(0, sp.chaseLookY, -7.5).applyMatrix4(root.matrixWorld);
    const lerp = Math.min(1, dt * 7.5);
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
    camera.fov = 60 + Math.min(11, vehicleCtrl.speedKmh * 0.045);
    camera.updateProjectionMatrix();
  } else if (mode === 'wide') {
    tmpWorldPos.set(0, 7.6, 15.8).applyMatrix4(root.matrixWorld);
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
    camera.fov = 68;
    camera.updateProjectionMatrix();
  } else if (mode === 'cockpit') {
    tmpWorldPos.copy(sp.cockpitOffset).applyMatrix4(vehicleCtrl.rig.body.matrixWorld);
    tmpWorldLook.copy(sp.cockpitLook).applyMatrix4(vehicleCtrl.rig.body.matrixWorld);
    camera.position.copy(tmpWorldPos);
    camera.lookAt(tmpWorldLook);
    camera.fov = 72;
    camera.updateProjectionMatrix();
  }
}

// Keep directional shadow frustum & sky dome centered on the active car
function updateSunFollow() {
  if (!vehicleCtrl) return;
  const p = TIME_PRESETS[state.timeOfDay] || TIME_PRESETS.golden;
  const cp = vehicleCtrl.pos;
  sky.mesh.position.set(cp.x, 0, cp.z);
  sunLight.target.position.set(cp.x, cp.y, cp.z);
  sunLight.position.set(
    cp.x + p.sunDir.x * 160,
    cp.y + p.sunDir.y * 160,
    cp.z + p.sunDir.z * 160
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

// Horn hold button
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

// Interactive draggable On-Screen Steering Wheel
let wheelDragging = false;
let wheelStartAngle = 0;
let wheelCurrentDeg = 0;

function getPointerAngle(e) {
  const rect = steerWheelEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return Math.atan2(e.clientY - cy, e.clientX - cx);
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
  const ang = getPointerAngle(e) - wheelStartAngle;
  let deg = (ang * 180) / Math.PI;
  // Normalize wrap-around
  while (deg > 180) deg -= 360;
  while (deg < -180) deg += 360;
  wheelCurrentDeg = THREE.MathUtils.clamp(deg, -110, 110);
  // Left rotation = positive steer in our vehicle physics
  input.wheelSteer = -wheelCurrentDeg / 110;
  steerWheelEl.style.transform = `rotate(${wheelCurrentDeg}deg)`;
  steerWheelEl.setAttribute('aria-valuenow', String(Math.round(-input.wheelSteer * 100)));
});

const releaseWheel = () => {
  wheelDragging = false;
};
steerWheelEl.addEventListener('pointerup', releaseWheel);
steerWheelEl.addEventListener('pointercancel', releaseWheel);

// Keyboard support
window.addEventListener('keydown', (e) => {
  if (settingsDialog.open) return;
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    e.preventDefault();
  }
  input.keys.add(code);
  if (!state.started) return;

  if (e.repeat) return;
  if (code === 'KeyC') cycleCamera();
  else if (code === 'KeyV') cycleVehicle();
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

// HUD button bindings
btnSwitchCar.addEventListener('click', () => { audio.unlock(); cycleVehicle(); });
btnCamera.addEventListener('click', () => { audio.unlock(); cycleCamera(); });
btnLights.addEventListener('click', () => {
  audio.unlock();
  setHeadlights(!state.headlightsOn);
  showToast(`Headlights ${state.headlightsOn ? 'ON' : 'OFF'}`);
  audio.playClick(state.headlightsOn ? 680 : 420);
});
btnReset.addEventListener('click', () => { audio.unlock(); resetCarToRoad(); });

// Fallback open handler if browser lacks HTML Invoker Commands (`commandfor`)
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  btnSettings.addEventListener('click', () => {
    if (!settingsDialog.open) settingsDialog.showModal();
  });
}

// Fallback light-dismiss for browsers without <dialog closedby="any">
if (!('closedBy' in HTMLDialogElement.prototype)) {
  let pressedOutside = false;
  const isOutside = (e) => {
    const r = settingsDialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  settingsDialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e); });
  settingsDialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e)) settingsDialog.close();
  });
}

// Settings modal segmented buttons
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
  showToast(state.wetRoads ? 'Wet road reflections ON' : 'Dry asphalt restored');
});

toggleAudio.addEventListener('change', () => {
  audio.unlock();
  audio.setEnabled(toggleAudio.checked);
});

// Start screen vehicle picker
document.querySelectorAll('.vehicle-pick-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const carId = btn.dataset.startCar;
    document.querySelectorAll('.vehicle-pick-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.selectedCar = carId;
    if (vehicleCtrl) {
      const spec = vehicleCtrl.switchVehicle(carId);
      audio.setProfile(spec.audioProfile);
      vehicleNameLabel.textContent = spec.shortName;
    }
  });
});

startBtn.addEventListener('click', () => {
  if (!mapApi || !vehicleCtrl) return;
  audio.unlock();
  audio.playClick(640);
  state.started = true;
  startOverlay.classList.add('is-hidden');
  hudLayer.hidden = false;
  camInit = false;
  showToast(`${VEHICLES[state.selectedCar].name} ready — Drive safe on NH-24!`);
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) {
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  }
});

// ==================== BOOT & MAIN LOOP ====================
function gatherInput() {
  const k = input.keys;
  const keyLeft = k.has('ArrowLeft') || k.has('KeyA');
  const keyRight = k.has('ArrowRight') || k.has('KeyD');
  const keyGas = k.has('ArrowUp') || k.has('KeyW');
  const keyBrake = k.has('ArrowDown') || k.has('KeyS') || k.has('Space');

  let steer = 0;
  if (keyLeft || input.touchLeft) steer += 1;
  if (keyRight || input.touchRight) steer -= 1;
  if (state.controlStyle === 'wheel' && Math.abs(input.wheelSteer) > 0.01) {
    steer = input.wheelSteer;
  }

  return {
    steer,
    throttle: keyGas || input.touchGas,
    brake: keyBrake || input.touchBrake,
  };
}

let lastTime = performance.now();
let lastLocUpdate = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  // Smooth spring return on on-screen steering wheel when not dragging
  if (!wheelDragging && Math.abs(wheelCurrentDeg) > 0.2) {
    wheelCurrentDeg *= Math.exp(-9.5 * dt);
    if (Math.abs(wheelCurrentDeg) < 0.25) wheelCurrentDeg = 0;
    input.wheelSteer = -wheelCurrentDeg / 110;
    steerWheelEl.style.transform = `rotate(${wheelCurrentDeg.toFixed(1)}deg)`;
  }

  if (mapApi) mapApi.update(dt);

  if (vehicleCtrl) {
    const driveInput = state.started && !settingsDialog.open
      ? gatherInput()
      : { steer: 0, throttle: false, brake: false };

    const tel = vehicleCtrl.update(dt, driveInput, mapApi);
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

  if (composer && bloomPass.enabled) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

async function init() {
  startBtn.disabled = true;
  try {
    loadingStatus.textContent = 'Loading anandnagar_map.geojson…';
    mapApi = await loadAnandNagarMap(scene, './anandnagar_map.geojson');

    loadingStatus.textContent = 'Applying atmosphere & lighting…';
    applyAtmosphere('golden');
    applyQuality('medium');

    loadingStatus.textContent = 'Spawning vehicles on NH-24…';
    vehicleCtrl = new VehicleController(scene, state.selectedCar);
    vehicleCtrl.placeAt(mapApi.spawnPoint);
    vehicleNameLabel.textContent = VEHICLES[state.selectedCar].shortName;
    audio.setProfile(VEHICLES[state.selectedCar].audioProfile);

    loadingStatus.textContent = `Loaded real map: ${mapApi.stats.roads} roads • ${mapApi.stats.bridges} NH-24 bridges • ${mapApi.stats.buildings} buildings • ${mapApi.stats.water} water bodies`;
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
