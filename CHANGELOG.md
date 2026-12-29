# Changelog

All notable changes to **Horology Catoptric** are documented in this file.

## [1.0.0] - 2026-12-29

Initial full release featuring a complete 15-chamber optical and mechanical puzzle adventure built with HTML5 Canvas, ES Modules JavaScript, Vite, and Vitest.

### Added
- **Project & Tooling:** Vite 6 dev/build pipeline, Vitest 3 with `v8` coverage, ESLint 9 flat config, Prettier, `jsconfig.json`, and modular `src/` architecture.
- **Antique Visual Identity & Rendering:** Offscreen-cached guilloché watch mainplate, perlage polish, Roman numeral bezel, volumetric sunshafts, breathing mainspring, oscillating balance wheel, multi-depth dust motes/bokeh, and pooled `ParticleSystem` VFX.
- **Catoptric Optics Engine (`src/optics/`):** Specular mirror reflection, single-sided mirrors, fixed brass reflectors, crystal beam splitters, sapphire/ruby optical filters, color-matched solar receivers, and loop-safe optical relay repeaters.
- **Mechanical & Gravity Systems (`src/mechanics/`):** Interlocking gear trains (ratio propagation & odd-loop jam detection), sliding shutter gates, brass counterweights, floor/ceiling pressure plates, gravity inversion pads, plumb-bob gravity mirrors, moving sweeper/piston hazards (with solar braking & light occlusion), slipping mainspring tension coil, and oscillating/cyclical Gravity Clock.
- **Player & Gameplay (`src/game/`):** Smooth 8-directional top-down & 2D gravity platforming (coyote time, jump buffering, `Shift` precision focus), sliding capsule/circle collisions, progressive `ObjectiveTracker`, objective validation, guarded state machine (`TITLE`, `PLAYING`, `PAUSED`, `LEVEL_COMPLETE`, `VICTORY`), and `localStorage` mastery persistence.
- **Fifteen Handcrafted Chambers (`I–XV`):** From *I. The Chronometer Gate* through *XV. The Perpetual Heart*, culminating in a celebratory sunburst ending sequence and mastery rank summary.
- **Audio & UI:** Procedural Web Audio clockwork soundscape (9 synthesized effects), title crest with live progress bar, Chamber Select Gallery modal, chamber entry banner, compact Objectives Ribbon, and pause/victory overlays.
- **Automated Testing:** 23 unit and integration test suites (75 tests) including an end-to-end 15-chamber campaign sweep.
