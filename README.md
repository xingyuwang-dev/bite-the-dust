# Bite the Dust

M1 greybox prototype for a third-person road action game. The scene uses Babylon.js and Havok Physics V2.

## Run

Tested with Node.js 24 and pnpm 12. From the project root:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. The bike automatically cruises forward. Use **A/D** to steer, **left/right mouse buttons on the canvas** or **Q/E** to kick, and **Esc** to pause. Get alongside the cyan/yellow practice bikes to land hits. Both kicks share a 0.6-second action/cooldown, including misses; holding an attack key does not repeat it.

The HUD shows distance, hits and kick readiness. Toggle **Debug** to view FPS, player position and attack counts, or drop a temporary Havok test body. Changing tabs or losing focus pauses the game and clears input.

Driving speed and kick timings/ranges live in `src/data/balance.ts`. Rules update at 60 Hz; rendering interpolates movement and keeps the straight-road vanishing point fixed. Ten 24-metre road segments and four practice bikes are recycled. Combat uses entity IDs and box bounds; `BikeVisual` can be replaced with a GLB-backed visual without changing hit detection. Health, knockouts and chain reactions belong to M2.

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

`dist/` is a static build. Source art belongs in `art-source/`; released assets belong in `public/assets/`.
