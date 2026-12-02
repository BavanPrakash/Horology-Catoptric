# Horology Catoptric

An HTML5 Canvas optical and rotating-gravity puzzle game set inside an antique pocketwatch. Guide sunlight beams through five mechanical chambers by aligning brass reflectors, tripping escapement pallets, avoiding oscillating mainsprings, and harnessing 4-direction clockwork gravity.

## Chambers

1. **The First Reflection** *(Beginner)* — Core beam reflection fundamentals.
2. **The Slipping Mainspring** *(Intermediate)* — Multi-mirror optics with moving mainspring coils.
3. **The Broken Escapement** *(Advanced)* — Four reflectors and an interactive escapement-pallet corridor gate.
4. **The Gravity Clock** *(Expert)* — Rotating 4-direction gravity (`DOWN → LEFT → UP → RIGHT` every 5 actions), obstacles, and dual mainsprings.
5. **The Horological Masterpiece** *(Final)* — Combined 5-mirror optics, escapement corridor, moving mainsprings, and Master Seal convergence.

## Running Locally

Because the game uses native ES modules (`<script type="module">`), serve it over HTTP rather than opening `index.html` via `file://`:

```bash
npm start
```

Then open [http://127.0.0.1:4173/](http://127.0.0.1:4173/) in your browser (Node.js 18+ required; zero external dependencies).

## Controls

- **Select Mirror / Toggle Escapement:** Left-click or tap on the watch dial (`◎ Mirror` button or `Space` to cycle mirrors)
- **Rotate Selected Mirror:** `Q` / `E`, `A` / `D`, `←` / `→`, or `↺ CCW` / `CW ↻` HUD buttons
- **Pause / Resume:** `Esc` or `Pause` button
- **Restart Current Chamber:** `R` or `Restart Level` button
- **Menu & Save Management:** `Menu` opens the chamber selector; `RESET GAME` clears saved `localStorage` progression after confirmation

## Automated Tests

```bash
npm test
```

Runs all automated unit and integration suites using Node's built-in test runner (`node --test`).

## Project Structure

- `index.html`, `style.css`, `game.js` — Main entry point, responsive antique-watch UI/HUD, game loop, and modal/lifecycle wiring
- `assets/favicon.svg` — Pocketwatch vector icon
- `scripts/serve.mjs` — Zero-dependency static local HTTP server (`npm start`)
- `src/` — Optical raycasting (`light.js`, `physics.js`, `reflectors.js`, `receivers.js`), clockwork gravity (`gravity.js`), mainspring hazards (`src/hazards/mainspring.js`), mechanisms (`src/mechanisms/`), level definitions (`src/levels/`), renderer (`renderer.js`, `gears.js`), input (`input.js`), and persistence (`progression.js`)
- `tests/` — Automated `node --test` suites
