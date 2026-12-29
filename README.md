# NH-24 Drive: Anand Nagar

A hyper-realistic 3D open-world car driving web game built with **Three.js** (`0.170.0`, ES modules bundled locally in `./vendor/three/` with zero external CDN dependencies), `EffectComposer`, `UnrealBloomPass`, and `ACESFilmicToneMapping`. Every road, elevated bridge, building, pond/basin, and forest polygon is generated strictly from real-world GPS coordinates in `anandnagar_map.geojson` (centered on **Anand Nagar / Pharenda, NH-24, Uttar Pradesh**).

## Features

- **Real-World GeoJSON World (`mapLoader.js`)**
  - Projects WGS84 latitude/longitude coordinates from `anandnagar_map.geojson` into accurate 3D world meters centered on Anand Nagar (`83.27474°E, 27.10265°N`).
  - Zero fake/random buildings, roads, or trees — elements are placed strictly at their exact GeoJSON coordinates.
  - Multi-lane procedural PBR asphalt highways (`trunk`, `primary`, `secondary`) with white dashed markings, concrete shoulders, and wet-road puddle reflection toggle.
  - Elevated **NH-24 flyover bridges** (`bridge=yes`) with smooth cosine approach ramps, concrete side jersey parapets, underside girders, piers (clear of **NH-730** passing underneath), and night-lit street lamps.
  - Official green **NHAI overhead gantries & roadside signboards** labeled **ANAND NAGAR**, **PHARENDA**, **JUNGAIYA CHAURAHA**, and **SONAULI / GORAKHPUR**.
  - Extruded Indian brick/plaster buildings from exact footprints with emissive glowing windows that turn on automatically in **Night** mode.
  - GPU-instanced forest trees (`InstancedMesh`) strictly inside `natural=wood` polygons (and full `landuse=farmland` soil + crop-tuft rendering support for expanded GeoJSON datasets).
  - Animated normal-map water ripples and sky/sun reflections on all `natural=water` ponds and basins.
  - Railway level-crossing barriers (`railway=level_crossing`) and NHAI toll plaza (`barrier=toll_booth`) placed at their exact coordinates.

- **Two Modular Playable 3D Vehicles (`vehicles.js`)**
  - **Mahindra Thar Roxx (4x4 Off-Road SUV):** High ground clearance, chunky all-terrain tires, 4x4 suspension travel, rear spare wheel, LED halo DRLs, and full off-road speed across unpaved terrain & farmland.
  - **BMW M5 Competition (Sports Sedan):** Low aerodynamic stance, glossy metallic blue clearcoat, carbon-fiber roof & lip spoiler, quad exhausts, red brake lights, blistering highway acceleration, and responsive asphalt drifting.
  - Instant **"Switch Car"** button swaps vehicles anytime at your current location.

- **Photorealistic Graphics & Audio (`main.js`, `audio.js`)**
  - Procedural GLSL gradient sky dome with sun disc, Mie halo, and night stars baked into a dynamic `PMREMGenerator` environment map.
  - Moving `PCFSoftShadowMap` directional sunlight, `FogExp2` distance haze, `UnrealBloomPass` HDR glow, and `ACESFilmicToneMapping`.
  - Pure **Web Audio API** procedural synthesizer (zero external `.mp3` dependencies): SUV diesel & V8 sports engine harmonics, tire screech, off-road gravel rumble, and dual-tone Indian highway horn.

- **Mobile-First Controls & HUD**
  - Live circular GPS radar **mini-map** drawn directly from `anandnagar_map.geojson` showing roads, amber-highlighted bridges, water, buildings, woods, and rotating player arrow.
  - 4 camera views: **Chase**, **Bonnet / Hood**, **Driver Cockpit** (with rotating steering wheel & live digital cluster), and **High Cinematic Wide**.
  - Switchable **Left/Right Touch Buttons** or interactive draggable **On-Screen Steering Wheel**.
  - Settings modal (`⚙️`): **Control Style**, **Time & Atmosphere** (*Golden Hour*, *Clear Day*, *Night*), **Wet Road Reflections**, **Graphics Quality** (*Low / Medium / High*), and **Audio**.

## Project Structure

```
.
├── index.html               # Viewport, start overlay, HUD, mini-map & settings modal
├── styles.css               # Mobile-first glassmorphic UI, touch pedals & wheel CSS
├── main.js                  # Three.js scene, sky dome, post-processing, camera & loop
├── mapLoader.js             # GeoJSON parser, PBR roads, bridges, buildings & nature
├── vehicles.js              # Modular VEHICLES registry, 3D builders & driving physics
├── audio.js                 # Procedural Web Audio API engine, screech & horn
├── anandnagar_map.geojson   # Real-world GPS footprints for Anand Nagar / NH-24
└── README.md                # Documentation
```

## Controls

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| Accelerate | `W` / `↑` | **GAS** pedal |
| Brake / Reverse | `S` / `↓` / `Space` | **BRAKE / REV** pedal |
| Steer Left / Right | `A` / `D` or `←` / `→` | Left/Right buttons or Steering Wheel |
| Switch Camera | `C` | Camera button |
| Switch Car | `V` | Switch Car button |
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
