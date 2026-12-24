# Hedgerow

Original UK farm management sim about the pressures on British farming. Vite + TypeScript + canvas,
no server. Docs (Starlight) in `docs/`, published at `/hedgerow/docs/`.

- `npm run check` before every commit; conventional commits.
- Simulation in `src/sim/` is pure: no DOM, no mutation, randomness only from the seeded state.
  Drawing and sound in `src/view/`. Page shell in `src/main.ts`.
- Every number lives in `src/sim/config.ts`. After changing one, run `npm run balance`: `carryOn`
  should usually go bankrupt, `rotation` sometimes, `mixed` and `dairy` less often than `rotation`,
  `adapt` almost never.
- Real-world events are named in each event's `context`; anything after 2026 is `assumption: true`.
  Keep figures rounded and sourced in `docs/src/content/docs/reference/numbers.md`.
- Explanations go in `docs/`, code comments stay short.
- Public repo (MIT). Every push to main deploys to GitHub Pages (milesburton.com/hedgerow/). Keep
  homelab specifics out of this repo.
