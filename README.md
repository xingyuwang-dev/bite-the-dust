# Bite the Dust

M2 greybox prototype for a third-person road action game. The scene uses Babylon.js and Havok Physics V2, with damage, physical knockouts and collision chains.

## Run

Tested with Node.js 24 and pnpm 12. From the project root:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. The bike automatically cruises forward. Use **A/D** to steer, **left/right mouse buttons on the canvas** or **Q/E** to kick, and **Esc** to pause. Both kicks share a 0.6-second action/cooldown, including misses; holding an attack key does not repeat it.

Press **Restart** to reset the eight-target encounter, HP and chain statistics (distance and pause state are preserved). Stay in the centre and wait roughly one second for targets to approach: one left kick can launch a bike through two cars into a truck; two right kicks can launch a car toward a bike, explosive barrel and truck. Each kick deals 35 damage; bike/car/truck/barrel HP starts at 30/65/165/25. Nonlethal hits flash and tilt the target; only a fatal hit hands control to dynamic physics.

The HUD shows distance, knockouts, best chain and kick readiness. Toggle **Debug** to inspect HP, motion states, chain IDs, bodies and recent damage events. **Print Chain Log** prints up to 512 records to the browser console, including damage, source/target IDs, fixed ticks and fatal attribution. Changing tabs or losing focus pauses the game and clears input.

Driving speed and kick timings/ranges live in `src/data/balance.ts`; vehicle HP, size and mass live in `src/entities/Vehicle.ts`. `ChainSystem` owns collision damage and explosion tuning. Rules and Havok share Babylon's single 60 Hz deterministic step; rendering keeps the straight-road vanishing point fixed. Chains have no hop cap: real contact, speed and remaining HP determine propagation. Resting/out-of-range bodies are retired, and a fresh encounter appears after all targets leave.

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

`dist/` is a static build. Source art belongs in `art-source/`; released assets belong in `public/assets/`.

See [M2 validation](docs/m2-validation.md) for replay steps, coverage and remaining playtest work. Environmental destruction and large-scene performance budgets belong to M3.
