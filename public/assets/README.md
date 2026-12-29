# Public Assets

Place static files that should be served verbatim at `/` inside this directory:

- `images/` — Brass plates, engraved clockwork textures, mirror sprites, UI medallions
- `audio/` — Ambient clockwork ticks, escapement chimes, glass prism resonance (`.ogg` / `.mp3`)
- `fonts/` — Optional self-hosted serif fonts for offline builds

Reference files via root-relative paths (e.g. `/assets/audio/tick.ogg`) so Vite resolves them identically in dev and production builds.
