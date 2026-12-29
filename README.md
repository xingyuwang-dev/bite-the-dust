# Bite the Dust

M0 greybox prototype for a third-person road action game. The scene uses Babylon.js and Havok Physics V2.

## Run

Tested with Node.js 24 and pnpm 12. From the project root:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. Use **A/D** to move the placeholder bike and **Esc** or the button to pause. Toggle **Debug** to view runtime counters and drop a temporary Havok test body. Kick input is reserved for M1.

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

`dist/` is a static build. Source art belongs in `art-source/`; released assets belong in `public/assets/`.
