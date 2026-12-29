# Architecture Overview

Horology Catoptric separates pure simulation logic from browser rendering so every optical and mechanical rule is deterministic and testable in Node without a DOM.

## Layers

```text
DOM / HUD / Main Title Crest (src/main.js, src/styles/*)
        │  EventBus
        ▼
Rendering Foundation (src/rendering/)
  ├── ProceduralTextures.js  (offscreen-cached guilloché dial, perlage polish & grain)
  ├── AtmosphericLayer.js    (cathedral gears, mainspring, balance wheel, sunshafts, dust/bokeh)
  ├── MechanicalRenderer.js  (beveled brass gear trains, ruby chatons & riveted bulkheads)
  ├── OpticsRenderer.js      (sun-lantern emitters, compass mirrors, receiver dials, photon beams)
  ├── PlayerRenderer.js      (glowing automaton, spark trail, precision reticle, interaction tether)
  ├── CanvasManager.js       (DPR-aware 1280×720 stage scaling)
  └── Renderer.js            (multi-layer frame compositor)
        ▲  read-only render snapshot
        │
GameEngine (src/game/GameEngine.js)
  ├── Player (src/game/Player.js — 8-dir top-down & gravity platforming with coyote time)
  ├── Core (GameLoop, StateMachine, EventBus, InputManager, AudioManager, SaveManager)
  ├── Optics (RayTracer, LightBeam — mirrors, reflectors, splitters, filters, gates)
  ├── Mechanics (GearSystem, GravitySystem, Mechanism — gears, weights, plates, shutters)
  ├── Levels (levelSchema, level registry — I Chronometer, II Twin, III Shutter, IV Pendulum)
  └── Math (vec2, geometry, collision)
```

## Coordinate System

- Logical stage size is **1280 × 720** (`WORLD.WIDTH × WORLD.HEIGHT`).
- `CanvasManager` scales and letterboxes cleanly across any viewport aspect ratio and device pixel ratio (`<= 2`).
- `InputManager` converts every pointer event through `clientToWorld()` so hit-testing matches visuals identically at all sizes.

## Catoptric & Mechanical Coupling

1. Each fixed simulation tick (`1/60s`) traces every active emitter through `RayTracer.trace()`.
2. Mirrors reflect rays via `R = D - 2(D·N)N`; beam splitters emit reflected + transmitted halves; filters recolor transmitted beams; walls occlude; receivers accumulate incident intensity.
3. `updateReceivers()` charges solar dials over time when incident intensity exceeds `minIntensity`.
4. Charged receivers drive their linked gear IDs (`drivesGearId`); `solveGearTrain()` propagates alternating rotational velocity across meshed gears using exact tooth ratios and halts on odd-cycle jams.

## Adding a New Level

1. Create `src/levels/level02_<slug>.js` matching the schema in `src/levels/levelSchema.js`.
2. Export it in `LEVELS` inside `src/levels/index.js`.
3. Add a solution verification test in `tests/integration/` — `tests/unit/levelSchema.test.js` automatically validates every registered level.
