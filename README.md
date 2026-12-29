# NH-24 Drive: Anand Nagar

A hyper-realistic 3D open-world car driving web game built with **Three.js** (`0.170.0`, ES modules bundled locally in `./vendor/three/` with zero external CDN dependencies), `EffectComposer`, `UnrealBloomPass`, and `ACESFilmicToneMapping`. Every road, elevated bridge, building, pond/basin, and forest polygon is generated strictly from real-world GPS coordinates in `anandnagar_map.geojson` (centered on **Anand Nagar / Pharenda, NH-24, Uttar Pradesh**).

## Features

- **Real-World GeoJSON World (`mapLoader.js`)**
  - Exact layer heights (`terrain y=0`, `water y=0.06`, `roads y=0.085–0.11`, elevated **NH-24 flyover bridges** smoothly ramping to `y=5.5m`).
  - Worn natural asphalt (`#484a4d`) with dual tire tracks, dusty earthen shoulders (`#7d6a58`), and `maxAnisotropy` filtering for razor-sharp markings.
  - High-resolution `2048×512` bilingual green **NHAI overhead gantries & roadside signboards** (**ANAND NAGAR • आनंदनगर**, **PHARENDA • फरेंदा**, **JUNGAIYA CHAURAHA**, **SONAULI / GORAKHPUR**).
  - Extrudes all **12 explicit building footprints** (**S. S. Honda Dealership**, **Grameen Development Services**, **Anand Nagar Railway Station**, **Temple**) plus **~380+ instanced 1-to-3 story Indian brick/plaster houses, shops with shutters/awnings, and rooftop water tanks** across residential polygons & village nodes (all with glowing windows at night).
  - Authentic UP agricultural fields (`khet`) divided by low earthen bunds (`med`) and filled with dense GPU-instanced green & golden crop rows.
  - Organic bark-trunk Indian trees with layered **alpha-cut foliage canopies** and grounded contact shadows inside `natural=wood` and lining both sides of `NH24`, `NH730`, and `SH1`.
  - All `natural=water` ponds & basins with earthen banks and animated normal-map ripples.
  - Concrete electricity poles with sagging overhead power wires, NHAI milestones, railway tracks & crossing gates at all 4 `level_crossing` nodes, and the NHAI toll plaza at `toll_booth`.

- **Sole Hero Car: BMW M5 Competition (`vehicles.js`)**
  - Matched to the **Chalk / Light Warm Silver-Grey Metallic** reference finish (`MeshPhysicalMaterial` with `clearcoat: 1.0` & `PMREMGenerator` sky reflections), gloss-black roof/mirrors/double kidney grille/lip spoiler/finned rear diffuser, dark-chrome quad exhausts, smoked red L-shaped LED taillights, gloss-black multi-spoke M alloy wheels with **red brake calipers**, BMW roundel badges, and a soft dark **contact shadow** underneath.
  - **60Hz sub-stepped realistic driving physics:** progressive throttle (`0 → 25 km/h` in ~1.5s, `25 → 60 km/h` in ~3.5s, `60 → 100 km/h` in ~6s), natural coasting engine braking, smooth service braking with gated Reverse (`< 1.5 km/h`), and weighted speed-sensitive steering with damping.

- **Live AI Traffic & Pedestrians (`traffic.js`)**
  - 18 AI Indian highway vehicles (painted trucks, buses, sedans, hatchbacks, auto-rickshaws, motorcycles) cruising `NH24`, `NH730`, and `SH1` with headlights/taillights and safe spacing.
  - 26 animated pedestrians walking along Anand Nagar market shops, railway station, crossings, and bus stops.

- **Photorealistic Graphics, Rain & Audio (`main.js`, `audio.js`)**
  - Low Golden Hour directional sun casting `2048×2048` `PCFSoftShadowMap` shadows, natural `FogExp2` horizon haze, `ACESFilmicToneMapping`, half-res `UnrealBloomPass` strictly on lamps/headlights, live FPS readout, and rain streak particles under **Wet Roads & Rain**.
  - Pure **Web Audio API** procedural synthesizer (zero `.mp3` dependencies) for V8 engine harmonics, tire screech, off-road gravel rumble, and dual-tone horn.

- **Mobile-First Controls & HUD**
  - Live circular GPS radar **mini-map** drawn from `anandnagar_map.geojson` showing roads, amber-highlighted bridges, water, buildings, woods, and rotating player arrow.
  - 4 camera views: **Chase**, **Bonnet / Hood**, **Driver Cockpit** (with rotating steering wheel & live digital cluster), and **High Cinematic Wide**.
  - Switchable **Left/Right Touch Buttons** or interactive draggable **On-Screen Steering Wheel**.
  - Settings modal (`⚙️`): **Control Style**, **Time & Atmosphere** (*Golden Hour*, *Clear Day*, *Night*), **Wet Roads & Rain**, **Graphics Quality** (*Low / Medium / High*), and **Audio**.

## Project Structure

```
.
├── index.html               # Viewport, start overlay, HUD, mini-map & settings modal
├── styles.css               # Mobile-first glassmorphic UI, touch pedals & wheel CSS
├── main.js                  # Three.js scene, sky dome, post-processing, rain & loop
├── mapLoader.js             # GeoJSON parser, roads, bridges, houses, khet, trees & ponds
├── vehicles.js              # BMW M5 Competition builder & 60Hz realistic physics
├── traffic.js               # 18 AI Indian highway vehicles & 26 animated pedestrians
├── audio.js                 # Procedural Web Audio API engine, screech & horn
├── anandnagar_map.geojson   # Real-world GPS footprints for Anand Nagar / NH-24
├── vendor/three/            # Locally bundled Three.js 0.170.0 ES modules
└── README.md                # Documentation
```

## Controls

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| Accelerate | `W` / `↑` | **GAS** pedal |
| Brake / Reverse | `S` / `↓` / `Space` | **BRAKE / REV** pedal |
| Steer Left / Right | `A` / `D` or `←` / `→` | Left/Right buttons or Steering Wheel |
| Switch Camera | `C` | Camera button |
| Headlights ON/OFF | `L` | Lights button |
| Horn | `H` (hold) | Horn button (hold) |
| Reset to Nearest Road | `R` | Reset button |

## Running Locally

Because `anandnagar_map.geojson` is fetched via ES modules and HTTP `fetch()`, serve the folder with any static local web server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a modern browser.

## Map Data Note

The included `anandnagar_map.geojson` (from OpenStreetMap) contains **19 highway segments** (including **2 elevated NH-24 flyover bridges**), **12 buildings**, **13 residential landuse polygons**, **1 large wooded area (`natural=wood`)**, **12 water bodies (`pond` / `basin`)**, **4 railway level crossings**, and **1 toll booth**. No fake buildings, roads, or trees are fabricated outside the GeoJSON. The loader also supports `landuse=farmland` polygons with tilled soil and GPU-instanced crop tufts if you supply an expanded GeoJSON extract.
