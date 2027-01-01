# Bite the Dust

M3 greybox prototype for a third-person road action game, updated for the v0.3 roadmap. The scene uses Babylon.js and Havok Physics V2, with damage, physical knockouts and collision chains through vehicles and environment props.

## Run

Tested with Node.js 24 and pnpm 12. From the project root:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. The bike automatically cruises forward. Use **A/D** to steer, **left/right mouse buttons on the canvas** or **Q/E** to kick, and **Esc** to pause. Both kicks share a 0.6-second action/cooldown, including misses; holding an attack key does not repeat it.

Press **Restart** to reset the eight-target encounter, distance, HP and chain statistics. Missing an entire convoy without a knockout opens a failure panel: **Retry · Free** immediately starts a fresh attempt using the existing engine and WASM. Retry clears manual pause but respects background/ad pauses. Stay in the centre and wait roughly one second for targets to approach: one left kick can launch a bike through two cars into a truck; two right kicks can launch a car toward a bike, explosive barrel and truck. Each kick deals 35 damage; bike/car/truck/barrel HP starts at 30/65/165/25. Nonlethal hits flash and tilt the target; only a fatal hit hands control to dynamic physics.

On narrow screens or touch devices, hold the left steering area and tap the two kick buttons on the right. Controls sit below the 3D view. Multiple fingers are tracked independently; cancelled touches, rotation and lost focus clear input. Keyboard actions require focus on the canvas or game input controls.

The HUD shows distance, knockouts, best chain and kick readiness. Toggle **Debug** to inspect HP, motion states, chain IDs, bodies and recent damage events. **Load M3 Stress Encounter** resets into a repeatable 24-body scenario; wait about one second and press Q for a vehicle → tank → sign/tree/shack chain. Destroyed shacks release three physical fragments that can carry the chain onward. **Quality** cycles through Auto, Full and Low. Auto lowers road decoration and internal resolution after sustained slow frames, then restores them after sustained recovery; it never changes physics or damage rules. Restart and Retry replay the current encounter mode. **Print Chain Log** prints up to 512 records to the browser console, including damage, source/target IDs, fixed ticks and fatal attribution. Changing tabs or losing focus pauses the game and clears input. Debug also reports frame/physics p95, draw calls, mesh/body counts, pointer IDs, pause reasons and Retry-to-Control; **Test Ad Pause** exercises the same pause gate without a platform SDK.

Driving speed and kick timings/ranges live in `src/data/balance.ts`; vehicle HP, size and mass live in `src/entities/Vehicle.ts`. `ChainSystem` owns collision damage and explosion tuning. Rules and Havok share Babylon's single 60 Hz deterministic step; rendering keeps the straight-road vanishing point fixed. Chains have no hop cap: real contact, speed and remaining HP determine propagation. Resting/out-of-range bodies are retired. A successful convoy leads to the next encounter; a fully missed convoy offers free retry.

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

`dist/` is a static build. Source art belongs in `art-source/`; released assets belong in `public/assets/`.

The active plan is [roadmap.md](docs/roadmap.md). See [M3 validation](docs/m3-validation.md) for the environmental chain, pressure test and remaining performance limits; [v0.3 M1/M2 validation](docs/m1-m2-v03-validation.md) covers input, lifecycle and retry; [original M2 validation](docs/m2-validation.md) records the initial chain traces.

## Startup and profiling

The inline HTML/CSS loading screen renders before game code. `Bootstrap` loads the gameplay module and Havok binary in parallel using `AssetManifest`; later asset groups are empty until real content exists. A failed download offers **Retry Loading**. Audio creates one context on a trusted gesture, can fail silently without blocking play, and follows pause state; this milestone contains no sound assets.

**Debug → Print Startup Report** records FCP, engine/physics readiness, first game frame, first playable time, same-origin resource bytes and drawing dimensions. TTP requires a ready scene, enabled controls, active bodies and two completed simulation steps. All timestamps use the navigation time origin, including a second loading attempt.

```bash
pnpm build
pnpm profile:boot
```

Open `/cold/`, `/warm/`, `/slow/`, `/fail-once/` or `/shell-only/` at the printed local server. These profiles control cache headers, gzip and optional per-response delays; they are a local measurement fixture, not production hosting or phone emulation. See [M0 validation](docs/m0-v03-validation.md) for the measured results and remaining device checks.
