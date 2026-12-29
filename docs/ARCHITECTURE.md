# Architecture Overview

**Horology Catoptric** separates pure deterministic simulation logic from HTML5 Canvas rendering and DOM menus so every optical, mechanical, gravity, and progression rule can run headlessly in Vitest without a browser.

## Layers

```text
DOM / Menus / HUD (index.html, src/main.js, src/styles/*)
  ├── Title crest, Chamber Select Gallery (I–XV), Objectives Ribbon
  ├── Chamber Entry Banner, Pause Overlay & Victory Mastery Summary
        │  EventBus
        ▼
Rendering Foundation (src/rendering/)
  ├── ProceduralTextures.js  (offscreen-cached guilloché dial, perlage polish & grain)
  ├── AtmosphericLayer.js    (cathedral gears, mainspring, balance wheel, sunshafts, dust/bokeh)
  ├── ChamberRenderer.js     (floor drafting plates, conduits, START alcove, beacons, prompts)
  ├── MechanicalRenderer.js  (gear trains, bulkheads, gates, plates, weights, polarity pads)
  ├── OpticsRenderer.js      (emitters, mirrors/reflectors, splitters, filters, relays, beams)
  ├── HazardRenderer.js      (sweepers, pistons, slipping tension dial, Gravity Clock dial)
  ├── PlayerRenderer.js      (brass automaton, spark trail, precision reticle, reach tether)
  ├── ParticleSystem.js      (pooled additive sparks & harmonic shockwave rings)
  ├── EndingSequence.js      (victory sunburst nova, chime rings & starlight embers)
  ├── CanvasManager.js       (DPR-aware 1280×720 stage scaling)
  └── Renderer.js            (11-stage frame compositor with scratch-collection reuse)
        ▲  read-only render snapshot
        │
GameEngine (src/game/GameEngine.js)
  ├── Player (src/game/Player.js — 8-dir top-down + 2D gravity platforming)
  ├── ObjectiveTracker (src/game/ObjectiveTracker.js — staged steps & completion validation)
  ├── Core (GameLoop, StateMachine, EventBus, InputManager, AudioManager, SaveManager, AssetLoader)
  ├── Optics (RayTracer, LightBeam)
  ├── Mechanics (GearSystem, GravitySystem, GravityClock, HazardSystem, MainspringTension, Mechanism)
  ├── Levels (levelSchema + 15 handcrafted chambers I–XV)
  └── Math (vec2, geometry, collision)
```

## Coordinate System

- Logical stage size is **1280 × 720** (`WORLD.WIDTH × WORLD.HEIGHT`).
- `CanvasManager` scales and letterboxes cleanly across any viewport aspect ratio and device pixel ratio (`<= 2`).
- `InputManager` maps pointer events through `clientToWorld()` so hit-testing matches rendered geometry identically at all resolutions.

## Fixed-Timestep Simulation Pipeline (`1/60s`)

1. Advance `gravityClock` (if present) and `mainspring` slip tension.
2. Update moving `hazards` (honoring `brakedBy` solar/plate locks and slip speed surge).
3. Step `player` kinematics (top-down 8-dir or 2D gravity platforming) + collisions + `gravityPads` + `checkHazardCollisions()`.
4. Step pushable `weights` and `pressurePlates`.
5. Trace all emitters, mirrors, reflectors, splitters, filters, gates, light-blocking hazards, and optical `relays` via `RayTracer.trace()`.
6. Update solar `receivers`, sliding `gates`, pivoting/plumb-bob `mirrors`, and interlocking `gears`.
7. Evaluate `ObjectiveTracker` progress and validate `LEVEL_COMPLETE` / `VICTORY` transitions.

## Adding a New Chamber

1. Create `src/levels/level16_<slug>.js` conforming to `src/levels/levelSchema.js`.
2. Register it in `LEVELS` inside `src/levels/index.js` and add its Roman numeral in `src/main.js`.
3. Add a headless end-to-end solution test in `tests/integration/puzzleFlow.test.js` — `tests/unit/levelSchema.test.js` and `tests/integration/campaignSweep.test.js` automatically pick up every registered chamber.
