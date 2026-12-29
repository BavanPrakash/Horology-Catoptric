# Horology Catoptric

> **v1.0.0** — A 2D optical and mechanical puzzle adventure set inside antique golden pocket-watch machinery.

Built with **HTML5 Canvas**, modern **ES Modules JavaScript**, **Vite**, and **Vitest**.

## Quick Start

```bash
# Install dependencies (use npm.cmd on Windows PowerShell if scripts are restricted)
npm install

# Start local development server
npm run dev

# Run all unit and integration tests
npm test

# Run tests with v8 coverage report
npm run test:coverage

# Lint, test, and build production bundle
npm run check
```

## Controls

- **Move:** `WASD` or `Arrow Keys` (hold **`Shift`** for precision slow-walk & fine analog mirror alignment).
- **Jump (Gravity Chambers):** `Space` / `W` / `Up Arrow` (includes coyote time & input buffering).
- **Invert Gravity (Gravity Chambers):** `G` or step onto glowing sapphire polarity runes.
- **Rotate Optics:** Drag any brass mirror/splitter directly, scroll wheel, or press **`Q` / `E`** (rotates nearest mirror in reach, or selected optic).
- **Cycle Selected Optic:** `Tab` · **Pause:** `Esc` / `P` · **Reset Chamber:** `R`.
- **Chamber Select Gallery:** Click **`Chambers`** from the Title screen or Pause menu, or use the `I–XV` pills in the top HUD bar.

## Fifteen-Chamber Campaign (`I–XV`)

| Chamber | Title | Core Mechanics |
| --- | --- | --- |
| I | **The Chronometer Gate** | Guided onboarding, starting alcove, golden sunbeam reflection, energy conduits & 3-gear train |
| II | **The Twin Escapements** | Crystal beam splitter, fixed brass reflector & dual solar dials |
| III | **The Golden Shutter** | Two-stage optical latch retracting a sliding brass shutter gate |
| IV | **The Pendulum Well** | Gravity platforming, coyote-time jumps, brass counterweight & pressure-plate shutter |
| V | **The Mainspring Vault** | Sweeping tension blade, compressing escapement piston, hitstop, i-frames & Chronometer Sparks |
| VI | **The Inverted Escapement** | Polarity inversion pad, sapphire optical filter, counterweight gate & coupled dual mirrors |
| VII | **The Grand Catoptric** | Light-blocking sweeping mainspring braked by a solar latch dial + crystal splitter |
| VIII | **The Slipping Mainspring** | 3-stage finale combining slipping tension surges, stabilizer brake dial, shutter gate & coupled mirrors |
| IX | **The Cathedral Array** | Dual-color reflection lattice, counter-geared (`-1`) coupled mirrors, optical relay repeaters & twin escapement towers |
| X | **The Broken Escapement** | 4-stage grand restoration: shutter gate, ruby dial braking mainspring & pivoting broken mirror into golden→sapphire relay heart |
| XI | **The Plumb-Bob Pendulum** | Gravity-responsive plumb-bob mirror & ceiling counterweight drop unlocking dual solar dials |
| XII | **The Zenith Dial** | 12-hour finale uniting gravity inversion, ceiling counterweight, ruby brake, plumb-bob mirror, sapphire relay & 3-gear Zenith crown |
| XIII | **The Gravity Clock** | Periodic Gravity Clock shifting polarity every 4s, solar-dial lock, light-blocking sweeper, piston hazard, plumb-bob mirror & sapphire heart |
| XIV | **The Sovereign Chronometer** | Ultimate synthesis uniting **all 13 mechanics**: splitter, ruby/sapphire optics, Gravity Clock, polarity pad, slipping coil, sweeper + piston hazards, counterweight gate, plumb-bob mirror, relay turret, coupled mirrors, fixed reflector & twin gear trains |
| XV | **The Perpetual Heart** | Campaign finale featuring a **4-way cyclical Gravity Clock**, slipping mainspring, optical-mechanical restoration & 4-gear Perpetual Heart driving the celebratory ending sequence |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with HMR at `http://localhost:5173` |
| `npm run build` | Bundle optimized assets into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run all Vitest unit and integration tests once |
| `npm run test:watch` | Run Vitest in interactive watch mode |
| `npm run test:coverage` | Run tests and emit `text`, `html`, and `lcov` coverage |
| `npm run lint` | Run ESLint across `src/` and `tests/` |
| `npm run format` | Format code with Prettier |
| `npm run check` | Run lint + tests + production build |

## Documentation & Release Notes

- Architecture overview: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Release history: [CHANGELOG.md](CHANGELOG.md)
- Static release output: `npm run build` generates self-contained production assets in `dist/`.
