# Horology Catoptric

> A 2D optical and mechanical puzzle adventure set inside antique golden pocket-watch machinery.

Built with **HTML5 Canvas**, modern **ES Modules JavaScript**, **Vite**, and **Vitest**.

## Quick Start

```bash
# Install dependencies (use npm.cmd in PowerShell if script execution is restricted)
npm install

# Start local development server
npm run dev

# Run unit and integration tests
npm test

# Run tests with coverage report
npm run test:coverage

# Lint and build for production
npm run check
```

## Controls (Starter Puzzle: I. The Chronometer Gate)

- **Drag** any brass mirror directly to rotate it.
- **Click** a mirror to select it, then use **Q / E** or **Left / Right Arrow** (hold **Shift** for fine precision) or **Mouse Wheel** to rotate.
- **Tab** cycles the selected mirror.
- **R** resets the current puzzle.

## Project Structure

```text
Horology Catoptric/
├── index.html                  # Watch-case viewport shell & HUD overlay
├── package.json                # Scripts & devDependencies
├── vite.config.js              # Dev server, @ alias & production build
├── vitest.config.js            # Unit/integration testing & v8 coverage
├── eslint.config.js            # ESLint flat config (src + tests + configs)
├── jsconfig.json               # Editor path mapping & IntelliSense
├── public/
│   ├── favicon.svg             # Pocket-watch SVG favicon
│   └── assets/                 # Future sprites, audio & self-hosted fonts
├── docs/
│   └── ARCHITECTURE.md         # Layer overview & authoring guide
├── src/
│   ├── main.js                 # Bootstrap, DOM wiring & loop lifecycle
│   ├── styles/
│   │   ├── theme.css           # Antique brass & sunbeam design tokens
│   │   └── main.css            # Stage framing, HUD & modal styles
│   ├── core/                   # EventBus, StateMachine, GameLoop, Input, Audio, Save, Assets
│   ├── math/                   # Immutable 2D vector & ray intersection geometry
│   ├── optics/                 # Catoptric ray tracer & beam segment models
│   ├── mechanics/              # Interlocking gear train solver & solar receivers
│   ├── levels/                 # Level schema validator, registry & starter level
│   ├── rendering/              # DPR CanvasManager, procedural brass textures & Renderer
│   └── game/                   # Headless GameEngine orchestrator
└── tests/
    ├── setup.js                # Shared Vitest setup
    ├── unit/                   # Math, ray tracer, gear train, loop, bus & schema tests
    └── integration/            # End-to-end headless puzzle solution verification
```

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
