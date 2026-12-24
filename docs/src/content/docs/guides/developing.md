---
title: Developing
description: Run, test, rebalance and change the game.
---

```sh
npm install
npm run dev        # the game, at http://localhost:5173
npm run check      # Biome lint, type check, unit tests
npm run balance    # play 500 seeds with three scripted strategies
npm --prefix docs install && npm --prefix docs run dev   # these docs
```

You need Node 22 or later.

## Changing a number

Every figure is in `src/sim/config.ts`: crop costs and yields, payments, interest, weather chances,
market shocks and the policy timeline. Change it there and nowhere else. Then:

1. run `npm test`;
2. run `npm run balance` and check the three strategies still separate:
   - `carryOn` (wheat everywhere) should usually go bankrupt;
   - `rotation` should sometimes;
   - `mixed` (rotation, leys and sheep bought with a loan) should do better than `rotation`;
   - `dairy` (a financed conversion and 110 cows) should do better than `rotation`;
   - `adapt` (rotation, margins, solar, shop, succession) should almost never;
3. update [Numbers and sources](../../reference/numbers/) if the figure has a source.

## Adding an event

1. Add the event to `WEATHER`, `SHOCKS` or `TIMELINE` in the config, with a `context` line naming the real event.
2. Mark anything after 2026 with `assumption: true`; the news panel labels it.
3. Add its effect in the matching phase of `src/sim/engine.ts`.
4. Add a test.

## Conventions

- Conventional commits (`feat:`, `fix:`, `docs:` …); CI checks them on pull requests.
- The simulation (`src/sim/`) is pure. It doesn't touch the DOM, mutate state or call `Math.random`:
  randomness comes from the seeded generator in the state.
- Short code comments; explanations belong in these docs.
- Every push to `main` deploys the game and these docs to GitHub Pages.
